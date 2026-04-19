from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from datetime import datetime, timezone
from decimal import Decimal
from typing import List

from app.database import get_db
from app.models import User, SwapRequest, SwapStatus, CreditTxType, UserRole
from app.schemas import SwapRequestCreate, SwapRequestResponse
from app.deps import get_current_user
from app.routes.credits import deduct_credits, add_credits
from app.config import get_settings

router = APIRouter(prefix="/swaps", tags=["swaps"])
settings = get_settings()


@router.post("/request", response_model=SwapRequestResponse, status_code=201)
def create_swap_request(
    payload: SwapRequestCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != UserRole.DRIVER:
        raise HTTPException(403, "Only drivers can request swaps")

    cost = Decimal(str(settings.credit_cost_swap))
    deduct_credits(
        db, current_user, cost,
        CreditTxType.SWAP,
        description="Shift swap request fee",
    )

    swap = SwapRequest(
        requester_id=current_user.id,
        target_driver_id=payload.target_driver_id,
        notes=payload.notes,
        credit_cost=cost,
    )
    db.add(swap)
    db.commit()
    db.refresh(swap)
    return SwapRequestResponse.model_validate(swap)


@router.post("/{swap_id}/facilitate", response_model=SwapRequestResponse)
def facilitate_swap(
    swap_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != UserRole.COORDINATOR:
        raise HTTPException(403, "Only coordinators can facilitate swaps")

    swap = db.query(SwapRequest).filter(
        SwapRequest.id == swap_id,
        SwapRequest.status == SwapStatus.REQUESTED,
    ).first()
    if not swap:
        raise HTTPException(404, "Swap request not found or already resolved")

    # Deduct coordinator facilitation fee from requester
    requester = db.query(User).filter(User.id == swap.requester_id).first()
    coord_fee = Decimal(str(settings.credit_cost_coordinator))
    deduct_credits(
        db, requester, coord_fee,
        CreditTxType.COORDINATOR_FACILITATION,
        reference_id=swap_id,
        description="Coordinator facilitation fee",
    )

    # Credit coordinator
    platform_cut = Decimal(str(float(coord_fee) * settings.platform_fee_pct / 100))
    coordinator_earnings = coord_fee - platform_cut
    add_credits(
        db, current_user, coordinator_earnings,
        CreditTxType.COORDINATOR_FACILITATION,
        reference_id=swap_id,
        description="Swap facilitation earnings",
    )

    swap.coordinator_id = current_user.id
    swap.status = SwapStatus.COMPLETED
    swap.resolved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(swap)
    return SwapRequestResponse.model_validate(swap)


@router.post("/{swap_id}/accept", response_model=SwapRequestResponse)
def accept_swap(
    swap_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != UserRole.DRIVER:
        raise HTTPException(403, "Only drivers can accept swap requests")

    swap = db.query(SwapRequest).filter(
        SwapRequest.id == swap_id,
        SwapRequest.target_driver_id == current_user.id,
        SwapRequest.status == SwapStatus.REQUESTED,
    ).first()
    if not swap:
        raise HTTPException(404, "Swap request not found")

    swap.status = SwapStatus.ACCEPTED
    db.commit()
    db.refresh(swap)
    return SwapRequestResponse.model_validate(swap)


@router.get("/open", response_model=List[SwapRequestResponse])
def list_open_swaps(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role not in [UserRole.COORDINATOR, UserRole.ADMIN]:
        raise HTTPException(403, "Coordinators and admins only")
    swaps = (
        db.query(SwapRequest)
        .filter(SwapRequest.status == SwapStatus.REQUESTED)
        .order_by(SwapRequest.created_at.desc())
        .limit(50)
        .all()
    )
    return [SwapRequestResponse.model_validate(s) for s in swaps]


@router.get("/my", response_model=List[SwapRequestResponse])
def my_swaps(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    swaps = (
        db.query(SwapRequest)
        .filter(SwapRequest.requester_id == current_user.id)
        .order_by(SwapRequest.created_at.desc())
        .limit(50)
        .all()
    )
    return [SwapRequestResponse.model_validate(s) for s in swaps]
