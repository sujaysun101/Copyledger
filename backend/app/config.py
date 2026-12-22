from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "sqlite:///./copyledger.db"
    celery_broker_url: str = "redis://localhost:6379/0"
    celery_task_always_eager: bool = False
    shopify_mode: str = "fake"  # "fake" until real per-shop OAuth tokens are wired


settings = Settings()
