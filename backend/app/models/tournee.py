import uuid
from datetime import datetime

from sqlalchemy import Column, Date, DateTime, ForeignKey, Index, Integer, String, ARRAY
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from app.database import Base


class Tournee(Base):
    __tablename__ = "tournees"
    __table_args__ = (
        Index("idx_tournees_tenant_date", "tenant_id", "date"),
        Index("idx_tournees_tenant_statut", "tenant_id", "statut"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id = Column(UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False)
    livreur_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    # Zone configuration (set by admin before scanning)
    zone_name = Column(String(100), nullable=True)                    # "Zone Nord"
    accepted_cp = Column(ARRAY(String), default=list)                 # ['75001','75002'] — empty = accept all
    max_colis = Column(Integer, default=50)

    # Workflow: draft → optimized → ready → in_progress → completed
    statut = Column(String(20), default="draft")

    date = Column(Date, nullable=False)
    ordre_json = Column(JSONB, nullable=True)     # Ordered list of colis UUIDs from OR-Tools
    distance_totale_m = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)

    # Relationships
    tenant = relationship("Tenant", back_populates="tournees")
    livreur = relationship("User", back_populates="tournees")
    colis_links = relationship(
        "TourneeColis", back_populates="tournee",
        lazy="selectin", order_by="TourneeColis.position_ordre",
    )


class TourneeColis(Base):
    """Ordered association between a tournée and its colis."""
    __tablename__ = "tournee_colis"

    tournee_id = Column(UUID(as_uuid=True), ForeignKey("tournees.id", ondelete="CASCADE"), primary_key=True)
    colis_id = Column(UUID(as_uuid=True), ForeignKey("colis.id"), primary_key=True)
    position_ordre = Column(Integer, nullable=False)

    tournee = relationship("Tournee", back_populates="colis_links")
    colis = relationship("Colis", back_populates="tournee_links")
