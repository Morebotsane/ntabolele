import enum
import uuid
from datetime import datetime
from sqlalchemy import (
    Column, String, Float, Boolean, DateTime, ForeignKey,
    Enum, Text, Integer, Numeric, UniqueConstraint, Index
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.database import Base


def gen_uuid():
    return str(uuid.uuid4())


# ─── Enums ───────────────────────────────────────────────────────────────────

class UserRole(str, enum.Enum):
    PASSENGER = "passenger"
    DRIVER = "driver"
    COORDINATOR = "coordinator"
    ADMIN = "admin"


class TripStatus(str, enum.Enum):
    PENDING = "pending"
    MATCHED = "matched"
    EN_ROUTE = "en_route"
    PICKED_UP = "picked_up"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class PaymentProvider(str, enum.Enum):
    MPESA = "mpesa"
    ECOCASH = "ecocash"
    CPAY = "cpay"


class PaymentStatus(str, enum.Enum):
    PENDING = "pending"
    SUCCESS = "success"
    FAILED = "failed"
    CANCELLED = "cancelled"


class CreditTxType(str, enum.Enum):
    DEPOSIT = "deposit"
    HAIL = "hail"
    SWAP = "swap"
    TRIP_COMPLETION = "trip_completion"
    COORDINATOR_FACILITATION = "coordinator_facilitation"
    PLATFORM_FEE = "platform_fee"
    REFUND = "refund"
    ADMIN_ADJUSTMENT = "admin_adjustment"


class SwapStatus(str, enum.Enum):
    REQUESTED = "requested"
    ACCEPTED = "accepted"
    COMPLETED = "completed"
    REJECTED = "rejected"
    CANCELLED = "cancelled"


# ─── Core Models ─────────────────────────────────────────────────────────────

class User(Base):
    __tablename__ = "users"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    phone = Column(String(20), unique=True, nullable=False, index=True)
    name = Column(String(100), nullable=False)
    email = Column(String(200), unique=True, nullable=True)
    password_hash = Column(String(200), nullable=False)
    role = Column(Enum(UserRole), nullable=False, default=UserRole.PASSENGER)
    credits = Column(Numeric(12, 4), nullable=False, default=0.0)
    is_active = Column(Boolean, default=True)
    is_verified = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    # Relationships
    driver_profile = relationship("DriverProfile", back_populates="user", uselist=False)
    trips_as_passenger = relationship("Trip", back_populates="passenger", foreign_keys="Trip.passenger_id")
    trips_as_driver = relationship("Trip", back_populates="driver", foreign_keys="Trip.driver_id")
    credit_ledger = relationship("CreditLedger", back_populates="user")
    payments = relationship("Payment", back_populates="user")
    refresh_tokens = relationship("RefreshToken", back_populates="user")


class DriverProfile(Base):
    __tablename__ = "driver_profiles"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    user_id = Column(UUID(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    license_number = Column(String(50), unique=True, nullable=False)
    is_available = Column(Boolean, default=False)
    is_on_trip = Column(Boolean, default=False)
    current_lat = Column(Float, nullable=True)
    current_lng = Column(Float, nullable=True)
    location_updated_at = Column(DateTime(timezone=True), nullable=True)
    rating = Column(Float, default=5.0)
    total_trips = Column(Integer, default=0)
    total_earnings_credits = Column(Numeric(12, 4), default=0.0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    user = relationship("User", back_populates="driver_profile")
    vehicle = relationship("Vehicle", back_populates="driver", uselist=False)


class Vehicle(Base):
    __tablename__ = "vehicles"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    driver_id = Column(UUID(as_uuid=False), ForeignKey("driver_profiles.id", ondelete="CASCADE"), unique=True)
    plate_number = Column(String(20), unique=True, nullable=False)
    make = Column(String(50), nullable=False)
    model = Column(String(50), nullable=False)
    year = Column(Integer, nullable=True)
    color = Column(String(30), nullable=True)
    capacity = Column(Integer, default=4)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    driver = relationship("DriverProfile", back_populates="vehicle")


class Trip(Base):
    __tablename__ = "trips"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    passenger_id = Column(UUID(as_uuid=False), ForeignKey("users.id"), nullable=False)
    driver_id = Column(UUID(as_uuid=False), ForeignKey("users.id"), nullable=True)
    status = Column(Enum(TripStatus), default=TripStatus.PENDING, nullable=False)

    # Origin
    origin_lat = Column(Float, nullable=False)
    origin_lng = Column(Float, nullable=False)
    origin_address = Column(Text, nullable=True)

    # Destination
    dest_lat = Column(Float, nullable=False)
    dest_lng = Column(Float, nullable=False)
    dest_address = Column(Text, nullable=True)

    # Credits
    estimated_fare_credits = Column(Numeric(10, 4), nullable=True)
    actual_fare_credits = Column(Numeric(10, 4), nullable=True)
    platform_fee_credits = Column(Numeric(10, 4), nullable=True)

    # Timing
    requested_at = Column(DateTime(timezone=True), server_default=func.now())
    matched_at = Column(DateTime(timezone=True), nullable=True)
    picked_up_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    cancelled_at = Column(DateTime(timezone=True), nullable=True)
    cancel_reason = Column(Text, nullable=True)

    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    # Relationships
    passenger = relationship("User", back_populates="trips_as_passenger", foreign_keys=[passenger_id])
    driver = relationship("User", back_populates="trips_as_driver", foreign_keys=[driver_id])

    __table_args__ = (
        Index("idx_trips_passenger_id", "passenger_id"),
        Index("idx_trips_driver_id", "driver_id"),
        Index("idx_trips_status", "status"),
    )


class CreditLedger(Base):
    """Immutable append-only ledger. Never update rows."""
    __tablename__ = "credit_ledger"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    user_id = Column(UUID(as_uuid=False), ForeignKey("users.id"), nullable=False)
    tx_type = Column(Enum(CreditTxType), nullable=False)
    amount = Column(Numeric(12, 4), nullable=False)        # positive = credit, negative = debit
    balance_after = Column(Numeric(12, 4), nullable=False)
    reference_id = Column(String(100), nullable=True)      # trip_id, payment_id, etc.
    description = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    user = relationship("User", back_populates="credit_ledger")

    __table_args__ = (
        Index("idx_ledger_user_id", "user_id"),
        Index("idx_ledger_created_at", "created_at"),
    )


class Payment(Base):
    __tablename__ = "payments"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    user_id = Column(UUID(as_uuid=False), ForeignKey("users.id"), nullable=False)
    provider = Column(Enum(PaymentProvider), nullable=False)
    amount_lsl = Column(Numeric(10, 2), nullable=False)
    credits_to_add = Column(Numeric(10, 4), nullable=False)
    provider_reference = Column(String(200), nullable=True)
    internal_reference = Column(String(100), unique=True, nullable=False)
    status = Column(Enum(PaymentStatus), default=PaymentStatus.PENDING)
    phone_number = Column(String(20), nullable=False)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    # Relationships
    user = relationship("User", back_populates="payments")

    __table_args__ = (
        Index("idx_payments_user_id", "user_id"),
        Index("idx_payments_status", "status"),
    )


class SwapRequest(Base):
    __tablename__ = "swap_requests"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    requester_id = Column(UUID(as_uuid=False), ForeignKey("users.id"), nullable=False)
    target_driver_id = Column(UUID(as_uuid=False), ForeignKey("users.id"), nullable=True)
    coordinator_id = Column(UUID(as_uuid=False), ForeignKey("users.id"), nullable=True)
    status = Column(Enum(SwapStatus), default=SwapStatus.REQUESTED)
    notes = Column(Text, nullable=True)
    credit_cost = Column(Numeric(10, 4), default=0.5)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    resolved_at = Column(DateTime(timezone=True), nullable=True)

    requester = relationship("User", foreign_keys=[requester_id])
    target_driver = relationship("User", foreign_keys=[target_driver_id])
    coordinator = relationship("User", foreign_keys=[coordinator_id])


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    user_id = Column(UUID(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"))
    token_hash = Column(String(200), unique=True, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    revoked = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User", back_populates="refresh_tokens")
