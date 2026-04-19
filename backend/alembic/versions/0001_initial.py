"""initial schema

Revision ID: 0001_initial
Revises: 
Create Date: 2024-01-01 00:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("""
        DO $$ BEGIN
            CREATE TYPE userrole AS ENUM ('passenger', 'driver', 'coordinator', 'admin');
        EXCEPTION WHEN duplicate_object THEN NULL;
        END $$;
    """)
    op.execute("""
        DO $$ BEGIN
            CREATE TYPE tripstatus AS ENUM ('pending', 'matched', 'en_route', 'picked_up', 'completed', 'cancelled');
        EXCEPTION WHEN duplicate_object THEN NULL;
        END $$;
    """)
    op.execute("""
        DO $$ BEGIN
            CREATE TYPE paymentprovider AS ENUM ('mpesa', 'ecocash', 'cpay');
        EXCEPTION WHEN duplicate_object THEN NULL;
        END $$;
    """)
    op.execute("""
        DO $$ BEGIN
            CREATE TYPE paymentstatus AS ENUM ('pending', 'success', 'failed', 'cancelled');
        EXCEPTION WHEN duplicate_object THEN NULL;
        END $$;
    """)
    op.execute("""
        DO $$ BEGIN
            CREATE TYPE credittxtype AS ENUM (
                'deposit', 'hail', 'swap', 'trip_completion',
                'coordinator_facilitation', 'platform_fee', 'refund', 'admin_adjustment'
            );
        EXCEPTION WHEN duplicate_object THEN NULL;
        END $$;
    """)
    op.execute("""
        DO $$ BEGIN
            CREATE TYPE swapstatus AS ENUM ('requested', 'accepted', 'completed', 'rejected', 'cancelled');
        EXCEPTION WHEN duplicate_object THEN NULL;
        END $$;
    """)

    op.create_table(
        "users",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("phone", sa.String(20), unique=True, nullable=False),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("email", sa.String(200), unique=True, nullable=True),
        sa.Column("password_hash", sa.String(200), nullable=False),
        sa.Column("role", sa.Enum("passenger", "driver", "coordinator", "admin", name="userrole"), nullable=False),
        sa.Column("credits", sa.Numeric(12, 4), nullable=False, server_default="0"),
        sa.Column("is_active", sa.Boolean(), server_default="true"),
        sa.Column("is_verified", sa.Boolean(), server_default="false"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), onupdate=sa.func.now()),
    )
    op.create_index("idx_users_phone", "users", ["phone"])

    op.create_table(
        "driver_profiles",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("user_id", sa.String(), sa.ForeignKey("users.id", ondelete="CASCADE"), unique=True),
        sa.Column("license_number", sa.String(50), unique=True, nullable=False),
        sa.Column("is_available", sa.Boolean(), server_default="false"),
        sa.Column("is_on_trip", sa.Boolean(), server_default="false"),
        sa.Column("current_lat", sa.Float(), nullable=True),
        sa.Column("current_lng", sa.Float(), nullable=True),
        sa.Column("location_updated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("rating", sa.Float(), server_default="5.0"),
        sa.Column("total_trips", sa.Integer(), server_default="0"),
        sa.Column("total_earnings_credits", sa.Numeric(12, 4), server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    op.create_table(
        "vehicles",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("driver_id", sa.String(), sa.ForeignKey("driver_profiles.id", ondelete="CASCADE"), unique=True),
        sa.Column("plate_number", sa.String(20), unique=True, nullable=False),
        sa.Column("make", sa.String(50), nullable=False),
        sa.Column("model", sa.String(50), nullable=False),
        sa.Column("year", sa.Integer(), nullable=True),
        sa.Column("color", sa.String(30), nullable=True),
        sa.Column("capacity", sa.Integer(), server_default="4"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    op.create_table(
        "trips",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("passenger_id", sa.String(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("driver_id", sa.String(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("status", sa.Enum("pending", "matched", "en_route", "picked_up", "completed", "cancelled", name="tripstatus"), server_default="pending"),
        sa.Column("origin_lat", sa.Float(), nullable=False),
        sa.Column("origin_lng", sa.Float(), nullable=False),
        sa.Column("origin_address", sa.Text(), nullable=True),
        sa.Column("dest_lat", sa.Float(), nullable=False),
        sa.Column("dest_lng", sa.Float(), nullable=False),
        sa.Column("dest_address", sa.Text(), nullable=True),
        sa.Column("estimated_fare_credits", sa.Numeric(10, 4), nullable=True),
        sa.Column("actual_fare_credits", sa.Numeric(10, 4), nullable=True),
        sa.Column("platform_fee_credits", sa.Numeric(10, 4), nullable=True),
        sa.Column("requested_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("matched_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("picked_up_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cancel_reason", sa.Text(), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), onupdate=sa.func.now()),
    )
    op.create_index("idx_trips_passenger_id", "trips", ["passenger_id"])
    op.create_index("idx_trips_driver_id", "trips", ["driver_id"])
    op.create_index("idx_trips_status", "trips", ["status"])

    op.create_table(
        "credit_ledger",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("user_id", sa.String(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("tx_type", sa.Enum("deposit", "hail", "swap", "trip_completion", "coordinator_facilitation", "platform_fee", "refund", "admin_adjustment", name="credittxtype"), nullable=False),
        sa.Column("amount", sa.Numeric(12, 4), nullable=False),
        sa.Column("balance_after", sa.Numeric(12, 4), nullable=False),
        sa.Column("reference_id", sa.String(100), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("idx_ledger_user_id", "credit_ledger", ["user_id"])
    op.create_index("idx_ledger_created_at", "credit_ledger", ["created_at"])

    op.create_table(
        "payments",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("user_id", sa.String(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("provider", sa.Enum("mpesa", "ecocash", "cpay", name="paymentprovider"), nullable=False),
        sa.Column("amount_lsl", sa.Numeric(10, 2), nullable=False),
        sa.Column("credits_to_add", sa.Numeric(10, 4), nullable=False),
        sa.Column("provider_reference", sa.String(200), nullable=True),
        sa.Column("internal_reference", sa.String(100), unique=True, nullable=False),
        sa.Column("status", sa.Enum("pending", "success", "failed", "cancelled", name="paymentstatus"), server_default="pending"),
        sa.Column("phone_number", sa.String(20), nullable=False),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), onupdate=sa.func.now()),
    )

    op.create_table(
        "swap_requests",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("requester_id", sa.String(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("target_driver_id", sa.String(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("coordinator_id", sa.String(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("status", sa.Enum("requested", "accepted", "completed", "rejected", "cancelled", name="swapstatus"), server_default="requested"),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("credit_cost", sa.Numeric(10, 4), server_default="0.5"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
    )

    op.create_table(
        "refresh_tokens",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("user_id", sa.String(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("token_hash", sa.String(200), unique=True, nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked", sa.Boolean(), server_default="false"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table("refresh_tokens")
    op.drop_table("swap_requests")
    op.drop_table("payments")
    op.drop_table("credit_ledger")
    op.drop_table("trips")
    op.drop_table("vehicles")
    op.drop_table("driver_profiles")
    op.drop_table("users")
    for enum in ["userrole", "tripstatus", "paymentprovider", "paymentstatus", "credittxtype", "swapstatus"]:
        op.execute(f"DROP TYPE IF EXISTS {enum}")
