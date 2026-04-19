from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from decimal import Decimal

from app.database import get_db
from app.models import User, CreditLedger, CreditTxType
from app.schemas import CreditBalanceResponse, CreditLedgerEntry
from app.deps import get_current_user

router = APIRouter(prefix="/credits", tags=["credits"])


def deduct_credits(
    db: Session,
    user: User,
    amount: Decimal,
    tx_type: CreditTxType,
    reference_id: str = None,
    description: str = None,
) -> CreditLedger:
    """
    Atomically deduct credits from user and write to immutable ledger.
    Raises HTTPException if insufficient balance.
    """
    if Decimal(str(user.credits)) < amount:
        raise HTTPException(
            status_code=402,
            detail=f"Insufficient credits. Required: {amount}, Available: {user.credits}"
        )
    new_balance = Decimal(str(user.credits)) - amount
    user.credits = new_balance
    entry = CreditLedger(
        user_id=user.id,
        tx_type=tx_type,
        amount=-amount,
        balance_after=new_balance,
        reference_id=reference_id,
        description=description,
    )
    db.add(entry)
    return entry


def add_credits(
    db: Session,
    user: User,
    amount: Decimal,
    tx_type: CreditTxType,
    reference_id: str = None,
    description: str = None,
) -> CreditLedger:
    """Add credits to user and write to immutable ledger."""
    new_balance = Decimal(str(user.credits)) + amount
    user.credits = new_balance
    entry = CreditLedger(
        user_id=user.id,
        tx_type=tx_type,
        amount=amount,
        balance_after=new_balance,
        reference_id=reference_id,
        description=description,
    )
    db.add(entry)
    return entry


@router.get("/balance", response_model=CreditBalanceResponse)
def get_balance(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ledger = (
        db.query(CreditLedger)
        .filter(CreditLedger.user_id == current_user.id)
        .order_by(CreditLedger.created_at.desc())
        .limit(50)
        .all()
    )
    return CreditBalanceResponse(
        user_id=current_user.id,
        credits=current_user.credits,
        ledger=[CreditLedgerEntry.model_validate(e) for e in ledger],
    )


@router.get("/ledger", response_model=List[CreditLedgerEntry])
def get_ledger(
    skip: int = 0,
    limit: int = 100,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entries = (
        db.query(CreditLedger)
        .filter(CreditLedger.user_id == current_user.id)
        .order_by(CreditLedger.created_at.desc())
        .offset(skip)
        .limit(min(limit, 200))
        .all()
    )
    return [CreditLedgerEntry.model_validate(e) for e in entries]
