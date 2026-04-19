import json
import asyncio
from typing import Dict, Set
from fastapi import WebSocket
import redis.asyncio as aioredis
from app.config import get_settings

settings = get_settings()


class ConnectionManager:
    """
    Manages WebSocket connections with Redis pub/sub for cross-container support.
    Channels:
      - driver:{driver_id}    — trip requests sent to driver
      - passenger:{user_id}   — trip status updates to passenger
      - trip:{trip_id}        — broadcast to all parties on a trip
    """

    def __init__(self):
        self._connections: Dict[str, WebSocket] = {}  # user_id -> websocket
        self._redis: aioredis.Redis | None = None

    async def get_redis(self) -> aioredis.Redis:
        if self._redis is None:
            self._redis = await aioredis.from_url(
                settings.redis_url, decode_responses=True
            )
        return self._redis

    async def connect(self, user_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections[user_id] = websocket

    async def disconnect(self, user_id: str) -> None:
        self._connections.pop(user_id, None)

    async def send_to_user(self, user_id: str, data: dict) -> bool:
        """Send directly if connected on this instance, else via Redis."""
        ws = self._connections.get(user_id)
        if ws:
            try:
                await ws.send_json(data)
                return True
            except Exception:
                self._connections.pop(user_id, None)
        # Publish to Redis so other instances can deliver
        await self._publish(f"user:{user_id}", data)
        return False

    async def broadcast_trip(self, trip_id: str, data: dict) -> None:
        """Broadcast event to all parties subscribed to a trip channel."""
        await self._publish(f"trip:{trip_id}", data)

    async def _publish(self, channel: str, data: dict) -> None:
        r = await self.get_redis()
        await r.publish(channel, json.dumps(data))

    async def subscribe_and_forward(self, user_id: str, websocket: WebSocket) -> None:
        """
        Subscribe to user's personal Redis channel and forward messages
        to the WebSocket. Runs until the connection closes.
        """
        r = await self.get_redis()
        pubsub = r.pubsub()
        await pubsub.subscribe(f"user:{user_id}")
        try:
            async for message in pubsub.listen():
                if message["type"] == "message":
                    try:
                        data = json.loads(message["data"])
                        await websocket.send_json(data)
                    except Exception:
                        break
        finally:
            await pubsub.unsubscribe(f"user:{user_id}")
            await pubsub.aclose()


manager = ConnectionManager()
