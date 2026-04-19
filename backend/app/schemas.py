from pydantic import BaseModel, field_validator, model_validator
from typing import Optional, List
from datetime import datetime
from decimal import Decimal
from app.models import UserRole, TripStatus, PaymentProvider, PaymentStatus, CreditTxType, SwapStatus


# ─── Auth ─────────────────────────────────────────────────────────────────────

class RegisterRequest(BaseModel):
    phone: str
    name: str
    password: str
    role: UserRole = UserRole.PASSENGER
    email: Optional[str] = None

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        digits = "".join(c for c in v if c.isdigit() or c == "+")
        if len(digits) < 8:
            raise ValueError("Invalid phone number")
        return digits

    @field_validator("password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters")
        return v


class LoginRequest(BaseModel):
    phone: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    role: UserRole
    user_id: str


class RefreshRequest(BaseModel):
    refresh_token: str


# ─── User ────────────────────────────────────────────────────────────────────

class UserResponse(BaseModel):
    id: str
    phone: str
    name: str
    email: Optional[str]
    role: UserRole
    credits: Decimal
    is_active: bool
    is_verified: bool
    created_at: datetime

    class Config:
        from_attributes = True


class UserUpdateRequest(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None


# ─── Driver ──────────────────────────────────────────────────────────────────

class DriverProfileResponse(BaseModel):
    id: str
    user_id: str
    license_number: str
    is_available: bool
    is_on_trip: bool
    current_lat: Optional[float]
    current_lng: Optional[float]
    rating: float
    total_trips: int
    total_earnings_credits: Decimal

    class Config:
        from_attributes = True


class DriverRegisterRequest(BaseModel):
    license_number: str
    plate_number: str
    make: str
    model: str
    year: Optional[int] = None
    color: Optional[str] = None
    capacity: int = 4


class DriverLocationUpdate(BaseModel):
    lat: float
    lng: float


class DriverAvailabilityUpdate(BaseModel):
    is_available: bool


class NearbyDriverResponse(BaseModel):
    driver_id: str
    user_id: str
    name: str
    phone: str
    lat: float
    lng: float
    distance_km: float
    rating: float
    vehicle: Optional[dict] = None


# ─── Trip ─────────────────────────────────────────────────────────────────────

class HailRequest(BaseModel):
    origin_lat: float
    origin_lng: float
    origin_address: Optional[str] = None
    dest_lat: float
    dest_lng: float
    dest_address: Optional[str] = None


class TripResponse(BaseModel):
    id: str
    passenger_id: str
    driver_id: Optional[str]
    status: TripStatus
    origin_lat: float
    origin_lng: float
    origin_address: Optional[str]
    dest_lat: float
    dest_lng: float
    dest_address: Optional[str]
    estimated_fare_credits: Optional[Decimal]
    actual_fare_credits: Optional[Decimal]
    requested_at: datetime
    matched_at: Optional[datetime]
    picked_up_at: Optional[datetime]
    completed_at: Optional[datetime]

    class Config:
        from_attributes = True


class TripCancelRequest(BaseModel):
    reason: Optional[str] = None


# ─── Credits ─────────────────────────────────────────────────────────────────

class CreditLedgerEntry(BaseModel):
    id: str
    tx_type: CreditTxType
    amount: Decimal
    balance_after: Decimal
    reference_id: Optional[str]
    description: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


class CreditBalanceResponse(BaseModel):
    user_id: str
    credits: Decimal
    ledger: List[CreditLedgerEntry] = []


# ─── Payments ────────────────────────────────────────────────────────────────

class DepositRequest(BaseModel):
    provider: PaymentProvider
    amount_lsl: Decimal
    phone_number: str

    @field_validator("amount_lsl")
    @classmethod
    def validate_amount(cls, v: Decimal) -> Decimal:
        if v < 5:
            raise ValueError("Minimum deposit is M5")
        if v > 5000:
            raise ValueError("Maximum deposit is M5000")
        return v


class PaymentResponse(BaseModel):
    id: str
    provider: PaymentProvider
    amount_lsl: Decimal
    credits_to_add: Decimal
    status: PaymentStatus
    internal_reference: str
    created_at: datetime

    class Config:
        from_attributes = True


class PaymentCallbackMpesa(BaseModel):
    """Mpesa callback body"""
    ThirdPartyConvID: Optional[str] = None
    ConversationID: Optional[str] = None
    ResponseCode: str
    ResponseDesc: str
    TransactionID: Optional[str] = None


# ─── Swap ─────────────────────────────────────────────────────────────────────

class SwapRequestCreate(BaseModel):
    target_driver_id: Optional[str] = None
    notes: Optional[str] = None


class SwapRequestResponse(BaseModel):
    id: str
    requester_id: str
    target_driver_id: Optional[str]
    coordinator_id: Optional[str]
    status: SwapStatus
    notes: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


# ─── Admin ────────────────────────────────────────────────────────────────────

class AdminStatsResponse(BaseModel):
    total_users: int
    total_drivers: int
    total_passengers: int
    active_drivers: int
    total_trips: int
    active_trips: int
    total_credits_in_system: Decimal
    total_platform_revenue: Decimal


class AdminUserListItem(BaseModel):
    id: str
    phone: str
    name: str
    role: UserRole
    credits: Decimal
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


# ─── Health ───────────────────────────────────────────────────────────────────

class HealthResponse(BaseModel):
    status: str
    service: str
    version: str = "1.0.0"


class FullHealthResponse(BaseModel):
    status: str
    db: str
    redis: str
    version: str = "1.0.0"
