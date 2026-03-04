import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, Double, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID

from app.database import Base


class Geocache(Base):
    __tablename__ = "geocache"
    __table_args__ = (UniqueConstraint("adresse_normalisee", name="uq_geocache_adresse"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    adresse_normalisee = Column(Text, unique=True, nullable=False, index=True)
    lat = Column(Double, nullable=False)
    lng = Column(Double, nullable=False)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)
