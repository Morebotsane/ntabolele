import math
import json
from typing import List, Optional
from sqlalchemy.orm import Session
import redis

from app.models import DriverProfile, User, UserRole
from app.schemas import NearbyDriverResponse
from app.config import get_settings

settings = get_settings()


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Calculate distance between two lat/lng points in kilometres."""
    R = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(dlng / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return R * c


def get_nearby_drivers(
    db: Session,
    passenger_lat: float,
    passenger_lng: float,
    radius_km: float = None,
    limit: int = 10,
) -> List[NearbyDriverResponse]:
    """Find available drivers within radius, sorted by distance."""
    if radius_km is None:
        radius_km = settings.driver_search_radius_km

    drivers = (
        db.query(DriverProfile, User)
        .join(User, DriverProfile.user_id == User.id)
        .filter(
            DriverProfile.is_available == True,
            DriverProfile.is_on_trip == False,
            DriverProfile.current_lat.isnot(None),
            DriverProfile.current_lng.isnot(None),
            User.is_active == True,
        )
        .all()
    )

    nearby = []
    for profile, user in drivers:
        dist = haversine_km(
            passenger_lat, passenger_lng,
            profile.current_lat, profile.current_lng
        )
        if dist <= radius_km:
            vehicle_info = None
            if profile.vehicle:
                vehicle_info = {
                    "plate_number": profile.vehicle.plate_number,
                    "make": profile.vehicle.make,
                    "model": profile.vehicle.model,
                    "color": profile.vehicle.color,
                    "capacity": profile.vehicle.capacity,
                }
            nearby.append(
                NearbyDriverResponse(
                    driver_id=profile.id,
                    user_id=user.id,
                    name=user.name,
                    phone=user.phone,
                    lat=profile.current_lat,
                    lng=profile.current_lng,
                    distance_km=round(dist, 3),
                    rating=profile.rating,
                    vehicle=vehicle_info,
                )
            )

    nearby.sort(key=lambda d: d.distance_km)
    return nearby[:limit]


def estimate_fare(origin_lat: float, origin_lng: float, dest_lat: float, dest_lng: float) -> float:
    """Estimate fare in credits.
    Base: 0.5 credits (hail fee) + 0.05 credits/km for trip.
    """
    distance = haversine_km(origin_lat, origin_lng, dest_lat, dest_lng)
    base = settings.credit_cost_hail
    per_km = 0.05
    return round(base + (distance * per_km), 4)


def cache_driver_location(r: redis.Redis, driver_id: str, lat: float, lng: float) -> None:
    """Cache driver location in Redis for fast geo queries."""
    key = f"driver_loc:{driver_id}"
    data = json.dumps({"lat": lat, "lng": lng})
    r.setex(key, settings.driver_location_ttl_seconds, data)


def remove_driver_from_cache(r: redis.Redis, driver_id: str) -> None:
    r.delete(f"driver_loc:{driver_id}")
