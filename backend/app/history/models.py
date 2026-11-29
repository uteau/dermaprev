import uuid
from datetime import datetime

from sqlalchemy import JSON, Float, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base, UTCDateTime


class AnalysisRow(Base):
    """Resultado de un análisis. La foto nunca se guarda (Tabla 33 sin la referencia a la imagen)."""

    __tablename__ = "analyses"
    __table_args__ = (Index("ix_analyses_user_created", "user_id", "created_at"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=lambda: uuid.uuid4().hex)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime)
    level: Mapped[str] = mapped_column(String(8))
    top_label: Mapped[str] = mapped_column(String(16))
    confidence: Mapped[float] = mapped_column(Float)
    uncertainty: Mapped[float | None] = mapped_column(Float)
    probabilities: Mapped[dict[str, float]] = mapped_column(JSON)
    recommendation: Mapped[str] = mapped_column(Text)
    recommendation_source: Mapped[str] = mapped_column(String(16))
    model_name: Mapped[str] = mapped_column(String(200))
    model_kind: Mapped[str] = mapped_column(String(16))
    warning_shown_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    warning_confirmed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
