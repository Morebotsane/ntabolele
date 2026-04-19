from fastapi import APIRouter, Depends, HTTPException, Request, BackgroundTasks
from sqlalchemy.orm import Session
from decimal import Decimal
import uuid
from typing import List

from app.database import get_db
from app.models import User, Payment, PaymentStatus, PaymentProvider
from app.schemas import DepositRequest, PaymentResponse
from app.deps import get_current_user
from app.routes.credits import add_credits
from app.models import CreditTxType
from app.config import get_settings

router = APIRouter(prefix="/payments", tags=["payments"])
settings = get_settings()

# 1 LSL = 1 credit (adjustable business logic)
LSL_TO_CREDITS_RATE = Decimal("1.0")


def lsl_to_credits(amount_lsl: Decimal) -> Decimal:
    return (amount_lsl * LSL_TO_CREDITS_RATE).quantize(Decimal("0.0001"))


@router.post("/deposit", response_model=PaymentResponse, status_code=201)
async def initiate_deposit(
    payload: DepositRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    credits_to_add = lsl_to_credits(payload.amount_lsl)
    internal_ref = f"NTB-{uuid.uuid4().hex[:12].upper()}"

    payment = Payment(
        user_id=current_user.id,
        provider=payload.provider,
        amount_lsl=payload.amount_lsl,
        credits_to_add=credits_to_add,
        internal_reference=internal_ref,
        phone_number=payload.phone_number,
        status=PaymentStatus.PENDING,
    )
    db.add(payment)
    db.commit()
    db.refresh(payment)

    # In sandbox/dev mode auto-confirm; in production call provider API
    if settings.environment == "development":
        background_tasks.add_task(_auto_confirm_payment, payment.id)
    else:
        if payload.provider == PaymentProvider.MPESA:
            background_tasks.add_task(_initiate_mpesa, payment.id, str(payload.phone_number), float(payload.amount_lsl))
        elif payload.provider == PaymentProvider.ECOCASH:
            background_tasks.add_task(_initiate_ecocash, payment.id, str(payload.phone_number), float(payload.amount_lsl))
        elif payload.provider == PaymentProvider.CPAY:
            background_tasks.add_task(_initiate_cpay, payment.id, str(payload.phone_number), float(payload.amount_lsl))

    return PaymentResponse.model_validate(payment)


async def _auto_confirm_payment(payment_id: str):
    """Dev-only: auto-confirm payment after 2s delay."""
    import asyncio
    await asyncio.sleep(2)
    from app.database import SessionLocal
    db = SessionLocal()
    try:
        payment = db.query(Payment).filter(Payment.id == payment_id).first()
        if payment and payment.status == PaymentStatus.PENDING:
            _credit_user(db, payment)
    finally:
        db.close()


def _credit_user(db: Session, payment: Payment):
    payment.status = PaymentStatus.SUCCESS
    user = db.query(User).filter(User.id == payment.user_id).first()
    if user:
        add_credits(
            db, user, payment.credits_to_add,
            CreditTxType.DEPOSIT,
            reference_id=payment.id,
            description=f"Deposit via {payment.provider.value}: M{payment.amount_lsl}",
        )
    db.commit()


async def _initiate_mpesa(payment_id: str, phone: str, amount: float):
    """Initiate Mpesa C2B payment. Production implementation."""
    import httpx, base64, json
    from app.database import SessionLocal
    db = SessionLocal()
    try:
        payment = db.query(Payment).filter(Payment.id == payment_id).first()
        if not payment:
            return
        # Encrypt API key with public key (Mpesa standard)
        # This is a simplified version; full implementation requires RSA encryption
        headers = {
            "Authorization": f"Bearer {settings.mpesa_api_key}",
            "Content-Type": "application/json",
            "Origin": "developer.mpesa.vodacom.co.ls",
        }
        body = {
            "input_Amount": str(amount),
            "input_Country": "LSO",
            "input_Currency": "LSL",
            "input_CustomerMSISDN": phone,
            "input_ServiceProviderCode": settings.mpesa_service_provider_code,
            "input_ThirdPartyConversationID": payment.internal_reference,
            "input_TransactionReference": payment.internal_reference,
            "input_PurchasedItemsDesc": "Ntabolele credit deposit",
        }
        async with httpx.AsyncClient() as client:
            resp = await client.post(
                f"{settings.mpesa_base_url}/ipg/v2/vodacomLSO/c2bPayment/singleStage/",
                headers=headers,
                json=body,
                timeout=30,
            )
            data = resp.json()
            if data.get("output_ResponseCode") == "INS-0":
                payment.provider_reference = data.get("output_TransactionID")
                _credit_user(db, payment)
            else:
                payment.status = PaymentStatus.FAILED
                payment.error_message = data.get("output_ResponseDesc", "Payment failed")
                db.commit()
    except Exception as e:
        payment.status = PaymentStatus.FAILED
        payment.error_message = str(e)
        db.commit()
    finally:
        db.close()


async def _initiate_ecocash(payment_id: str, phone: str, amount: float):
    import httpx
    from app.database import SessionLocal
    db = SessionLocal()
    try:
        payment = db.query(Payment).filter(Payment.id == payment_id).first()
        if not payment:
            return
        headers = {
            "Authorization": f"Bearer {settings.ecocash_api_key}",
            "Content-Type": "application/json",
        }
        body = {
            "msisdn": phone,
            "amount": str(amount),
            "currency": "LSL",
            "reference": payment.internal_reference,
            "description": "Ntabolele credit deposit",
        }
        async with httpx.AsyncClient() as client:
            resp = await client.post(
                f"{settings.ecocash_base_url}/payments/charge",
                headers=headers, json=body, timeout=30,
            )
            data = resp.json()
            if data.get("status") == "SUCCESS":
                payment.provider_reference = data.get("transactionId")
                _credit_user(db, payment)
            else:
                payment.status = PaymentStatus.FAILED
                payment.error_message = data.get("message", "EcoCash payment failed")
                db.commit()
    except Exception as e:
        payment.status = PaymentStatus.FAILED
        payment.error_message = str(e)
        db.commit()
    finally:
        db.close()


async def _initiate_cpay(payment_id: str, phone: str, amount: float):
    import httpx
    from app.database import SessionLocal
    db = SessionLocal()
    try:
        payment = db.query(Payment).filter(Payment.id == payment_id).first()
        if not payment:
            return
        headers = {
            "X-API-Key": settings.c_pay_api_key or "",
            "Content-Type": "application/json",
        }
        body = {
            "merchantId": settings.c_pay_merchant_id,
            "phone": phone,
            "amount": amount,
            "currency": "LSL",
            "reference": payment.internal_reference,
        }
        async with httpx.AsyncClient() as client:
            resp = await client.post(
                f"{settings.c_pay_base_url}/charge",
                headers=headers, json=body, timeout=30,
            )
            data = resp.json()
            if data.get("success"):
                payment.provider_reference = data.get("paymentId")
                _credit_user(db, payment)
            else:
                payment.status = PaymentStatus.FAILED
                payment.error_message = data.get("error", "C-Pay payment failed")
                db.commit()
    except Exception as e:
        payment.status = PaymentStatus.FAILED
        payment.error_message = str(e)
        db.commit()
    finally:
        db.close()


# ─── Provider Callbacks ───────────────────────────────────────────────────────

@router.post("/callbacks/mpesa")
async def mpesa_callback(request: Request, db: Session = Depends(get_db)):
    body = await request.json()
    ref = body.get("input_ThirdPartyConversationID") or body.get("output_ThirdPartyConversationID")
    response_code = body.get("output_ResponseCode", "")

    if not ref:
        return {"status": "ignored"}

    payment = db.query(Payment).filter(Payment.internal_reference == ref).first()
    if not payment or payment.status != PaymentStatus.PENDING:
        return {"status": "ignored"}

    if response_code == "INS-0":
        payment.provider_reference = body.get("output_TransactionID")
        _credit_user(db, payment)
    else:
        payment.status = PaymentStatus.FAILED
        payment.error_message = body.get("output_ResponseDesc", "Failed")
        db.commit()

    return {"status": "ok"}


@router.post("/callbacks/ecocash")
async def ecocash_callback(request: Request, db: Session = Depends(get_db)):
    body = await request.json()
    ref = body.get("reference")
    if not ref:
        return {"status": "ignored"}

    payment = db.query(Payment).filter(Payment.internal_reference == ref).first()
    if not payment or payment.status != PaymentStatus.PENDING:
        return {"status": "ignored"}

    if body.get("status") == "SUCCESS":
        payment.provider_reference = body.get("transactionId")
        _credit_user(db, payment)
    else:
        payment.status = PaymentStatus.FAILED
        payment.error_message = body.get("message", "Failed")
        db.commit()

    return {"status": "ok"}


@router.get("/history", response_model=List[PaymentResponse])
def payment_history(
    skip: int = 0,
    limit: int = 20,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    payments = (
        db.query(Payment)
        .filter(Payment.user_id == current_user.id)
        .order_by(Payment.created_at.desc())
        .offset(skip).limit(min(limit, 100))
        .all()
    )
    return [PaymentResponse.model_validate(p) for p in payments]
