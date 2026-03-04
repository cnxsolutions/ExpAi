import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


class Tenant(Base):
    __tablename__ = "tenants"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String(255), nullable=False)
    slug = Column(String(100), unique=True, nullable=False, index=True)
    api_key_openai = Column(Text, nullable=True)  # Override global key per tenant
    depot_lat = Column("depot_lat", String(30), nullable=True)  # stored as string for flexibility
    depot_lng = Column("depot_lng", String(30), nullable=True)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)

    # Relationships
    users = relationship("User", back_populates="tenant", lazy="noload")
    colis = relationship("Colis", back_populates="tenant", lazy="noload")
    tournees = relationship("Tournee", back_populates="tenant", lazy="noload")
