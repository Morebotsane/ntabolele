"""
Seed script for development.
Run: docker compose exec backend python seed_data.py
"""
import sys
import os
sys.path.insert(0, os.path.dirname(__file__))

from decimal import Decimal
from app.database import SessionLocal, engine
from app.models import Base, User, DriverProfile, Vehicle, UserRole
from app.routes.auth import hash_password
from app.routes.credits import add_credits
from app.models import CreditTxType


def seed():
    db = SessionLocal()
    try:
        print("🌱 Seeding Ntabolele database...")

        # Admin
        admin = User(
            phone="+26650000001",
            name="Admin User",
            email="admin@ntabolele.ls",
            password_hash=hash_password("admin1234"),
            role=UserRole.ADMIN,
            is_verified=True,
        )
        db.add(admin)
        db.flush()
        add_credits(db, admin, Decimal("100"), CreditTxType.ADMIN_ADJUSTMENT, description="Seed credits")

        # Passengers
        passengers = [
            ("Thabo Mokoena", "+26657001001", "pass1234"),
            ("Lineo Molefe", "+26657001002", "pass1234"),
            ("Ntabiseng Ramonotsi", "+26657001003", "pass1234"),
        ]
        for name, phone, pw in passengers:
            u = User(
                phone=phone,
                name=name,
                password_hash=hash_password(pw),
                role=UserRole.PASSENGER,
                is_verified=True,
            )
            db.add(u)
            db.flush()
            add_credits(db, u, Decimal("50"), CreditTxType.DEPOSIT, description="Seed deposit")
            print(f"  ✓ Passenger: {name} ({phone})")

        # Drivers
        driver_data = [
            ("Motlatsi Sesing", "+26657002001", "pass1234", "B123LS", "Toyota", "Corolla", "white", "LS-DL-001"),
            ("Palesa Hlapane", "+26657002002", "pass1234", "C456LS", "Toyota", "Quantum", "silver", "LS-DL-002"),
            ("Teboho Letsie", "+26657002003", "pass1234", "D789LS", "VW", "Polo Vivo", "grey", "LS-DL-003"),
        ]
        driver_lats = [-29.315, -29.320, -29.308]
        driver_lngs = [27.480, 27.475, 27.490]

        for i, (name, phone, pw, plate, make, model, color, license_num) in enumerate(driver_data):
            u = User(
                phone=phone,
                name=name,
                password_hash=hash_password(pw),
                role=UserRole.DRIVER,
                is_verified=True,
            )
            db.add(u)
            db.flush()
            add_credits(db, u, Decimal("20"), CreditTxType.DEPOSIT, description="Seed credits")

            profile = DriverProfile(
                user_id=u.id,
                license_number=license_num,
                is_available=True,
                current_lat=driver_lats[i],
                current_lng=driver_lngs[i],
            )
            db.add(profile)
            db.flush()

            vehicle = Vehicle(
                driver_id=profile.id,
                plate_number=plate,
                make=make,
                model=model,
                year=2020,
                color=color,
                capacity=4,
            )
            db.add(vehicle)
            print(f"  ✓ Driver: {name} ({phone}) — {plate}")

        # Coordinators
        coordinators = [
            ("Mamorena Sithole", "+26657003001", "pass1234"),
        ]
        for name, phone, pw in coordinators:
            u = User(
                phone=phone,
                name=name,
                password_hash=hash_password(pw),
                role=UserRole.COORDINATOR,
                is_verified=True,
            )
            db.add(u)
            db.flush()
            add_credits(db, u, Decimal("30"), CreditTxType.DEPOSIT, description="Seed credits")
            print(f"  ✓ Coordinator: {name} ({phone})")

        db.commit()
        print("\n✅ Seed complete!")
        print("\n─── Login credentials ──────────────────────────")
        print("Admin:        +26650000001 / admin1234")
        print("Passenger:    +26657001001 / pass1234")
        print("Driver:       +26657002001 / pass1234")
        print("Coordinator:  +26657003001 / pass1234")
        print("────────────────────────────────────────────────")

    except Exception as e:
        db.rollback()
        print(f"❌ Seed failed: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed()
