from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from datetime import datetime, timezone
from decimal import Decimal
from typing import List
import asyncio
from fastapi import BackgroundTasks

from app.database import get_db
from app.models import User, Trip, DriverProfile, TripStatus, CreditTxType, UserRole
from app.schemas import HailRequest, TripResponse, TripCancelRequest
from app.deps import get_current_user, get_current_driver, get_current_passenger
from app.routes.credits import deduct_credits, add_credits
from app.matching import get_nearby_drivers, estimate_fare
from app.config import get_settings
from app.websockets.manager import manager

router = APIRouter(prefix="/trips", tags=["trips"])
settings = get_settings()


def _fare_to_decimal(v: float) -> Decimal:
    return Decimal(str(round(v, 4)))


@router.post("/hail", response_model=TripResponse, status_code=201)
async def hail_taxi(
    payload: HailRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_passenger),
):
    # Check for active trip
    active = db.query(Trip).filter(
        Trip.passenger_id == current_user.id,
        Trip.status.in_([TripStatus.PENDING, TripStatus.MATCHED, TripStatus.EN_ROUTE, TripStatus.PICKED_UP]),
    ).first()
    if active:
        raise HTTPException(400, "You already have an active trip")

    # Estimate fare
    fare = _fare_to_decimal(estimate_fare(
        payload.origin_lat, payload.origin_lng,
        payload.dest_lat, payload.dest_lng
    ))

    # Deduct hail fee immediately
    hail_cost = _fare_to_decimal(settings.credit_cost_hail)
    platform_cut = _fare_to_decimal(hail_cost * settings.platform_fee_pct / 100)

    deduct_credits(
        db, current_user, hail_cost,
        CreditTxType.HAIL,
        description="Taxi hail fee",
    )

    trip = Trip(
        passenger_id=current_user.id,
        origin_lat=payload.origin_lat,
        origin_lng=payload.origin_lng,
        origin_address=payload.origin_address,
        dest_lat=payload.dest_lat,
        dest_lng=payload.dest_lng,
        dest_address=payload.dest_address,
        estimated_fare_credits=fare,
        platform_fee_credits=platform_cut,
        status=TripStatus.PENDING,
    )
    db.add(trip)
    db.commit()
    db.refresh(trip)

    # Notify nearby drivers via WebSocket (fire-and-forget)
    nearby = get_nearby_drivers(db, payload.origin_lat, payload.origin_lng, limit=5)
    for driver in nearby:
        asyncio.create_task(
            manager.send_to_user(driver.user_id, {
                "event": "trip_request",
                "trip_id": trip.id,
                "passenger_name": current_user.name,
                "origin_lat": payload.origin_lat,
                "origin_lng": payload.origin_lng,
                "origin_address": payload.origin_address,
                "dest_address": payload.dest_address,
                "estimated_fare": float(fare),
            })
        )

    return TripResponse.model_validate(trip)


@router.post("/{trip_id}/accept", response_model=TripResponse)
async def accept_trip(
    trip_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_driver),
):
    trip = db.query(Trip).filter(Trip.id == trip_id, Trip.status == TripStatus.PENDING).first()
    if not trip:
        raise HTTPException(404, "Trip not found or no longer available")

    profile = current_user.driver_profile
    if not profile or not profile.is_available or profile.is_on_trip:
        raise HTTPException(400, "You are not available to accept trips")

    trip.driver_id = current_user.id
    trip.status = TripStatus.MATCHED
    trip.matched_at = datetime.now(timezone.utc)
    profile.is_on_trip = True
    profile.is_available = False
    db.commit()
    db.refresh(trip)

    # Notify passenger
    asyncio.create_task(
        manager.send_to_user(trip.passenger_id, {
            "event": "trip_matched",
            "trip_id": trip.id,
            "driver_name": current_user.name,
            "driver_phone": current_user.phone,
            "driver_lat": profile.current_lat,
            "driver_lng": profile.current_lng,
            "vehicle": {
                "plate": profile.vehicle.plate_number if profile.vehicle else None,
                "make": profile.vehicle.make if profile.vehicle else None,
                "model": profile.vehicle.model if profile.vehicle else None,
                "color": profile.vehicle.color if profile.vehicle else None,
            } if profile.vehicle else None,
        })
    )

    return TripResponse.model_validate(trip)


@router.post("/{trip_id}/start", response_model=TripResponse)
async def start_trip(
    trip_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_driver),
):
    trip = db.query(Trip).filter(
        Trip.id == trip_id,
        Trip.driver_id == current_user.id,
        Trip.status == TripStatus.MATCHED,
    ).first()
    if not trip:
        raise HTTPException(404, "Trip not found")

    trip.status = TripStatus.PICKED_UP
    trip.picked_up_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(trip)

    asyncio.create_task(
        manager.send_to_user(trip.passenger_id, {
            "event": "trip_started",
            "trip_id": trip.id,
        })
    )
    return TripResponse.model_validate(trip)


@router.post("/{trip_id}/complete", response_model=TripResponse)
async def complete_trip(
    trip_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_driver),
):
    trip = db.query(Trip).filter(
        Trip.id == trip_id,
        Trip.driver_id == current_user.id,
        Trip.status == TripStatus.PICKED_UP,
    ).first()
    if not trip:
        raise HTTPException(404, "Trip not found")

    fare = trip.estimated_fare_credits or _fare_to_decimal(settings.credit_cost_trip)
    platform_cut = _fare_to_decimal(float(fare) * settings.platform_fee_pct / 100)
    driver_earnings = fare - platform_cut

    # Deduct trip fare from passenger
    passenger = db.query(User).filter(User.id == trip.passenger_id).first()
    deduct_credits(db, passenger, fare, CreditTxType.TRIP_COMPLETION,
                   reference_id=trip.id, description="Trip fare")

    # Credit driver earnings
    driver_user = current_user
    add_credits(db, driver_user, driver_earnings, CreditTxType.TRIP_COMPLETION,
                reference_id=trip.id, description="Trip earnings")

    # Record platform fee
    add_credits(db, passenger, Decimal("0"), CreditTxType.PLATFORM_FEE,
                reference_id=trip.id, description=f"Platform fee: {platform_cut}")

    trip.status = TripStatus.COMPLETED
    trip.actual_fare_credits = fare
    trip.platform_fee_credits = platform_cut
    trip.completed_at = datetime.now(timezone.utc)

    profile = current_user.driver_profile
    profile.is_on_trip = False
    profile.is_available = True
    profile.total_trips += 1
    profile.total_earnings_credits = Decimal(str(profile.total_earnings_credits)) + driver_earnings

    db.commit()
    db.refresh(trip)

    asyncio.create_task(
        manager.send_to_user(trip.passenger_id, {
            "event": "trip_completed",
            "trip_id": trip.id,
            "fare_credits": float(fare),
        })
    )
    return TripResponse.model_validate(trip)


@router.post("/{trip_id}/cancel", response_model=TripResponse)
async def cancel_trip(
    trip_id: str,
    payload: TripCancelRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    trip = db.query(Trip).filter(
        Trip.id == trip_id,
        Trip.status.in_([TripStatus.PENDING, TripStatus.MATCHED, TripStatus.EN_ROUTE]),
    ).first()
    if not trip:
        raise HTTPException(404, "Trip not found or cannot be cancelled")

    if current_user.id not in [trip.passenger_id, trip.driver_id]:
        raise HTTPException(403, "Not your trip")

    trip.status = TripStatus.CANCELLED
    trip.cancelled_at = datetime.now(timezone.utc)
    trip.cancel_reason = payload.reason

    # Free up driver
    if trip.driver_id:
        driver_user = db.query(User).filter(User.id == trip.driver_id).first()
        if driver_user and driver_user.driver_profile:
            driver_user.driver_profile.is_on_trip = False
            driver_user.driver_profile.is_available = True

    db.commit()
    db.refresh(trip)

    notify_id = trip.passenger_id if current_user.id == trip.driver_id else trip.driver_id
    if notify_id:
        asyncio.create_task(
            manager.send_to_user(notify_id, {
                "event": "trip_cancelled",
                "trip_id": trip.id,
                "reason": payload.reason,
            })
        )
    return TripResponse.model_validate(trip)


@router.get("/active", response_model=TripResponse)
async def get_active_trip(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role == UserRole.PASSENGER:
        trip = db.query(Trip).filter(
            Trip.passenger_id == current_user.id,
            Trip.status.in_([TripStatus.PENDING, TripStatus.MATCHED, TripStatus.EN_ROUTE, TripStatus.PICKED_UP]),
        ).order_by(Trip.requested_at.desc()).first()
    else:
        trip = db.query(Trip).filter(
            Trip.driver_id == current_user.id,
            Trip.status.in_([TripStatus.MATCHED, TripStatus.EN_ROUTE, TripStatus.PICKED_UP]),
        ).order_by(Trip.requested_at.desc()).first()

    if not trip:
        raise HTTPException(404, "No active trip")
    return TripResponse.model_validate(trip)


@router.get("/history", response_model=List[TripResponse])
async def trip_history(
    skip: int = 0,
    limit: int = 20,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role == UserRole.PASSENGER:
        trips = db.query(Trip).filter(Trip.passenger_id == current_user.id)
    else:
        trips = db.query(Trip).filter(Trip.driver_id == current_user.id)

    trips = (
        trips.order_by(Trip.requested_at.desc())
        .offset(skip)
        .limit(min(limit, 100))
        .all()
    )
    return [TripResponse.model_validate(t) for t in trips]
