import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, Double, ForeignKey, Index, String, Text, Time, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


class Colis(Base):
    __tablename__ = "colis"
    __table_args__ = (
        UniqueConstraint("tenant_id", "hash_colis", name="uq_colis_tenant_hash"),
        Index("idx_colis_tenant_statut", "tenant_id", "statut"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id = Column(UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False)
    hash_colis = Column(String(64), nullable=False)

    # OCR extracted fields
    nom = Column(String(255), nullable=False)
    adresse = Column(Text, nullable=False)
    code_postal = Column(String(5), nullable=False)
    ville = Column(String(255), nullable=False)
    instructions = Column(Text, default="")
    telephone = Column(String(20), default="")

    # Post-processing fields
    adresse_normalisee = Column(Text, nullable=True)
    lat = Column(Double, nullable=True)
    lng = Column(Double, nullable=True)
    time_window_start = Column(Time, nullable=True)
    time_window_end = Column(Time, nullable=True)

    # Status & metadata
    statut = Column(String(20), default="pending")  # pending | assigned | delivered | failed
    image_url = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)

    # Relationships
    tenant = relationship("Tenant", back_populates="colis")
    tournee_links = relationship("TourneeColis", back_populates="colis", lazy="noload")
