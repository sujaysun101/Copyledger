from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from .config import settings

connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}
# In-memory SQLite (tests) needs one shared connection, or every session
# sees a different empty database.
poolclass = StaticPool if settings.database_url in ("sqlite://", "sqlite:///:memory:") else None
engine = create_engine(settings.database_url, connect_args=connect_args, poolclass=poolclass)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
