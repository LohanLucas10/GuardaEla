from functools import lru_cache

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", case_sensitive=False, extra="ignore")

    environment: str = "development"
    database_url: str = "sqlite:///./guardaela.db"

    jwt_secret: str = "change-me-in-production"
    jwt_algorithm: str = "HS256"
    jwt_expires_minutes: int = 60 * 24 * 7

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from_email: str = "no-reply@guardaela.app"
    smtp_from_name: str = "GuardaEla"
    smtp_use_tls: bool = True

    public_base_url: str = "http://localhost:8000"

    location_stationary_radius_meters: float = 30.0
    location_stationary_threshold_seconds: int = 300
    route_deviation_threshold_meters: float = 250.0

    max_trusted_contacts: int = 5
    max_checkpoints_before_escalation: int = 3

    media_root: str = "./media"
    evidence_audio_max_bytes: int = 25 * 1024 * 1024
    evidence_audio_allowed_mime_prefix: str = "audio/"

    enable_inproc_sweeper: bool = True
    sweep_interval_seconds: int = 30

    allowed_origins: list[str] = ["*"]
    trusted_hosts: list[str] = ["*"]

    @model_validator(mode="after")
    def validate_security_defaults(self) -> "Settings":
        if self.environment.lower() != "production":
            return self

        if self.jwt_secret == "change-me-in-production":
            raise ValueError("JWT_SECRET padrão não pode ser usado em produção.")
        if len(self.jwt_secret) < 32:
            raise ValueError("JWT_SECRET de producao deve ter pelo menos 32 caracteres.")
        if "*" in self.allowed_origins:
            raise ValueError("ALLOWED_ORIGINS nao pode usar wildcard em producao.")
        if "*" in self.trusted_hosts:
            raise ValueError("TRUSTED_HOSTS nao pode usar wildcard em producao.")
        if self.public_base_url.startswith("http://localhost") or self.public_base_url.startswith("http://127.0.0.1"):
            raise ValueError("PUBLIC_BASE_URL de producao nao pode apontar para localhost.")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
