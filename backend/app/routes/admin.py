from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
from decimal import Decimal
from typing import List

from app.database import get_db
from app.models import User, Trip, Payment, CreditLedger, DriverProfile
from app.models import UserRole, TripStatus, PaymentStatus, CreditTxType
from app.schemas import AdminStatsResponse, AdminUserListItem
from app.deps import get_current_admin
from app.routes.credits import add_credits, deduct_credits

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/stats", response_model=AdminStatsResponse)
def get_stats(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    total_users = db.query(func.count(User.id)).scalar()
    total_drivers = db.query(func.count(User.id)).filter(User.role == UserRole.DRIVER).scalar()
    total_passengers = db.query(func.count(User.id)).filter(User.role == UserRole.PASSENGER).scalar()
    active_drivers = db.query(func.count(DriverProfile.id)).filter(DriverProfile.is_available == True).scalar()
    total_trips = db.query(func.count(Trip.id)).scalar()
    active_trips = db.query(func.count(Trip.id)).filter(
        Trip.status.in_([TripStatus.PENDING, TripStatus.MATCHED, TripStatus.EN_ROUTE, TripStatus.PICKED_UP])
    ).scalar()
    total_credits = db.query(func.sum(User.credits)).scalar() or Decimal("0")
    platform_revenue = db.query(func.sum(func.abs(CreditLedger.amount))).filter(
        CreditLedger.tx_type == CreditTxType.PLATFORM_FEE
    ).scalar() or Decimal("0")

    return AdminStatsResponse(
        total_users=total_users,
        total_drivers=total_drivers,
        total_passengers=total_passengers,
        active_drivers=active_drivers,
        total_trips=total_trips,
        active_trips=active_trips,
        total_credits_in_system=total_credits,
        total_platform_revenue=platform_revenue,
    )


@router.get("/users", response_model=List[AdminUserListItem])
def list_users(
    skip: int = 0,
    limit: int = 50,
    role: UserRole = None,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    q = db.query(User)
    if role:
        q = q.filter(User.role == role)
    users = q.order_by(User.created_at.desc()).offset(skip).limit(min(limit, 200)).all()
    return [AdminUserListItem.model_validate(u) for u in users]


@router.patch("/users/{user_id}/deactivate")
def deactivate_user(
    user_id: str,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(404, "User not found")
    user.is_active = False
    db.commit()
    return {"status": "deactivated", "user_id": user_id}


@router.patch("/users/{user_id}/activate")
def activate_user(
    user_id: str,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(404, "User not found")
    user.is_active = True
    db.commit()
    return {"status": "activated", "user_id": user_id}


@router.post("/users/{user_id}/adjust-credits")
def adjust_credits(
    user_id: str,
    amount: float,
    reason: str = "Admin adjustment",
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(404, "User not found")

    amt = Decimal(str(abs(amount)))
    if amount >= 0:
        add_credits(db, user, amt, CreditTxType.ADMIN_ADJUSTMENT, description=reason)
    else:
        deduct_credits(db, user, amt, CreditTxType.ADMIN_ADJUSTMENT, description=reason)

    db.commit()
    return {"user_id": user_id, "new_balance": float(user.credits), "adjusted_by": admin.id}


@router.get("/trips")
def list_trips(
    skip: int = 0,
    limit: int = 50,
    status: TripStatus = None,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    q = db.query(Trip)
    if status:
        q = q.filter(Trip.status == status)
    trips = q.order_by(Trip.requested_at.desc()).offset(skip).limit(min(limit, 200)).all()
    return [
        {
            "id": t.id,
            "passenger_id": t.passenger_id,
            "driver_id": t.driver_id,
            "status": t.status,
            "fare": float(t.actual_fare_credits or 0),
            "requested_at": t.requested_at,
            "completed_at": t.completed_at,
        }
        for t in trips
    ]


@router.get("/payments")
def list_payments(
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    payments = (
        db.query(Payment)
        .order_by(Payment.created_at.desc())
        .offset(skip).limit(min(limit, 200))
        .all()
    )
    return [
        {
            "id": p.id,
            "user_id": p.user_id,
            "provider": p.provider,
            "amount_lsl": float(p.amount_lsl),
            "credits_to_add": float(p.credits_to_add),
            "status": p.status,
            "created_at": p.created_at,
        }
        for p in payments
    ]
