from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Depends, Query
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import asyncio
import redis
import logging

from app.config import get_settings
from app.database import engine
from app.models import Base
from app.routes import auth, drivers, trips, payments, credits, coordinators, admin
from app.websockets.manager import manager
from app.deps import get_redis

settings = get_settings()
logger = logging.getLogger("ntabolele")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Ntabolele API starting up...")
    yield
    logger.info("Ntabolele API shutting down...")


app = FastAPI(
    title="Ntabolele API",
    description="Two-sided taxi marketplace for Lesotho. Pay-per-use credit system.",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# ─── CORS ─────────────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:3000",
        "http://localhost:80",
        "http://localhost",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Routes ───────────────────────────────────────────────────────────────────
app.include_router(auth.router)
app.include_router(drivers.router)
app.include_router(trips.router)
app.include_router(payments.router)
app.include_router(credits.router)
app.include_router(coordinators.router)
app.include_router(admin.router)


# ─── Health ───────────────────────────────────────────────────────────────────
@app.get("/health", tags=["health"])
def health():
    return {"status": "ok", "service": "ntabolele", "version": "1.0.0"}


@app.get("/health/db", tags=["health"])
def health_db():
    try:
        with engine.connect() as conn:
            conn.execute(__import__("sqlalchemy").text("SELECT 1"))
        return {"status": "ok", "db": "connected"}
    except Exception as e:
        return {"status": "error", "db": str(e)}


@app.get("/health/redis", tags=["health"])
def health_redis():
    try:
        r = get_redis()
        r.ping()
        return {"status": "ok", "redis": "connected"}
    except Exception as e:
        return {"status": "error", "redis": str(e)}


# ─── WebSocket ────────────────────────────────────────────────────────────────
@app.websocket("/ws/{user_id}")
async def websocket_endpoint(
    websocket: WebSocket,
    user_id: str,
    token: str = Query(...),
):
    """
    WebSocket for real-time events.
    Connect: ws://host/ws/{user_id}?token=<access_token>
    """
    from jose import jwt, JWTError
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
        if payload.get("sub") != user_id or payload.get("type") != "access":
            await websocket.close(code=4001)
            return
    except JWTError:
        await websocket.close(code=4001)
        return

    await manager.connect(user_id, websocket)
    # Start Redis subscriber for cross-instance events
    redis_task = asyncio.create_task(manager.subscribe_and_forward(user_id, websocket))

    try:
        while True:
            data = await websocket.receive_json()
            # Handle client messages (e.g. driver location pings)
            if data.get("type") == "location":
                await manager.send_to_user(user_id, {"event": "location_ack", "received": True})
    except WebSocketDisconnect:
        pass
    finally:
        redis_task.cancel()
        await manager.disconnect(user_id)
