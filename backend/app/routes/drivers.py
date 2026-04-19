from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from datetime import datetime, timezone
from typing import List

from app.database import get_db
from app.models import User, DriverProfile, Vehicle, UserRole
from app.schemas import (
    DriverProfileResponse, DriverRegisterRequest,
    DriverLocationUpdate, DriverAvailabilityUpdate, NearbyDriverResponse
)
from app.deps import get_current_user, get_current_driver, get_db
from app.matching import get_nearby_drivers, cache_driver_location, remove_driver_from_cache
from app.deps import get_redis

router = APIRouter(prefix="/drivers", tags=["drivers"])


@router.post("/register", response_model=DriverProfileResponse, status_code=201)
def register_driver(
    payload: DriverRegisterRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != UserRole.DRIVER:
        raise HTTPException(400, "Only users with role 'driver' can register a driver profile")

    if current_user.driver_profile:
        raise HTTPException(400, "Driver profile already exists")

    existing_plate = db.query(Vehicle).filter(Vehicle.plate_number == payload.plate_number).first()
    if existing_plate:
        raise HTTPException(400, "Plate number already registered")

    profile = DriverProfile(
        user_id=current_user.id,
        license_number=payload.license_number,
    )
    db.add(profile)
    db.flush()

    vehicle = Vehicle(
        driver_id=profile.id,
        plate_number=payload.plate_number,
        make=payload.make,
        model=payload.model,
        year=payload.year,
        color=payload.color,
        capacity=payload.capacity,
    )
    db.add(vehicle)
    db.commit()
    db.refresh(profile)
    return DriverProfileResponse.model_validate(profile)


@router.get("/me", response_model=DriverProfileResponse)
def get_my_profile(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_driver),
):
    if not current_user.driver_profile:
        raise HTTPException(404, "Driver profile not found. Please register first.")
    return DriverProfileResponse.model_validate(current_user.driver_profile)


@router.patch("/location")
def update_location(
    payload: DriverLocationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_driver),
    r=Depends(get_redis),
):
    profile = current_user.driver_profile
    if not profile:
        raise HTTPException(404, "Driver profile not found")

    profile.current_lat = payload.lat
    profile.current_lng = payload.lng
    profile.location_updated_at = datetime.now(timezone.utc)
    db.commit()

    if profile.is_available:
        cache_driver_location(r, profile.id, payload.lat, payload.lng)

    return {"lat": payload.lat, "lng": payload.lng, "updated": True}


@router.patch("/availability")
def update_availability(
    payload: DriverAvailabilityUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_driver),
    r=Depends(get_redis),
):
    profile = current_user.driver_profile
    if not profile:
        raise HTTPException(404, "Driver profile not found")
    if profile.is_on_trip and payload.is_available == False:
        raise HTTPException(400, "Cannot go offline while on a trip")

    profile.is_available = payload.is_available
    db.commit()

    if not payload.is_available and profile.current_lat:
        remove_driver_from_cache(r, profile.id)
    elif payload.is_available and profile.current_lat:
        cache_driver_location(r, profile.id, profile.current_lat, profile.current_lng)

    return {"is_available": payload.is_available}


@router.get("/nearby", response_model=List[NearbyDriverResponse])
def nearby_drivers(
    lat: float,
    lng: float,
    radius_km: float = 5.0,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return get_nearby_drivers(db, lat, lng, radius_km=radius_km)
