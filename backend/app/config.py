from pydantic_settings import BaseSettings
from functools import lru_cache
from typing import Optional


class Settings(BaseSettings):
    # App
    app_name: str = "Ntabolele"
    environment: str = "development"
    secret_key: str
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 30
    algorithm: str = "HS256"

    # Database
    database_url: str

    # Redis
    redis_url: str = "redis://localhost:6379"

    # Payments
    mpesa_api_key: Optional[str] = None
    mpesa_public_key: Optional[str] = None
    mpesa_base_url: str = "https://openapi.m-pesa.com/sandbox"
    mpesa_service_provider_code: str = "171717"

    ecocash_api_key: Optional[str] = None
    ecocash_secret: Optional[str] = None
    ecocash_base_url: str = "https://api.ecocash.co.ls/sandbox"

    c_pay_api_key: Optional[str] = None
    c_pay_merchant_id: Optional[str] = None
    c_pay_base_url: str = "https://api.cpay.co.ls/sandbox"

    # Business logic
    platform_fee_pct: float = 20.0

    # Credit costs
    credit_cost_hail: float = 0.5
    credit_cost_swap: float = 0.5
    credit_cost_trip: float = 0.5
    credit_cost_coordinator: float = 0.25

    # Geo
    driver_search_radius_km: float = 5.0
    driver_location_ttl_seconds: int = 60

    class Config:
        env_file = ".env"
        case_sensitive = False


@lru_cache()
def get_settings() -> Settings:
    return Settings()
