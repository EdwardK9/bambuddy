"""Equipment inventory models: nozzles, build plates, hotends, tools, and kits.

Generalizes SpoolStats' old `materials` table into a proper hardware-inventory
entity, with wear/hour tracking so nozzle life can be logged automatically
once print-completion hooks are wired up (see `backend/app/services/usage_tracker.py`
for the equivalent pattern used for spool weight consumption).
"""

from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.core.database import Base


class Equipment(Base):
    """A piece of non-filament hardware: nozzle, build plate, hotend, tool, or kit."""

    __tablename__ = "equipment"

    id: Mapped[int] = mapped_column(primary_key=True)
    category: Mapped[str] = mapped_column(String(30))  # nozzle | build_plate | hotend | tool | kit | other
    name: Mapped[str] = mapped_column(String(150))  # e.g. "0.4mm Hardened Steel Nozzle"
    brand: Mapped[str | None] = mapped_column(String(100))
    model_no: Mapped[str | None] = mapped_column(String(100))
    size: Mapped[str | None] = mapped_column(String(50))  # e.g. nozzle diameter "0.4mm"
    barcode: Mapped[str | None] = mapped_column(String(100), index=True)
    status: Mapped[str] = mapped_column(String(20), default="active")  # active | retired
    purchased_at: Mapped[datetime | None] = mapped_column(DateTime)
    price_paid: Mapped[float | None] = mapped_column(Float)
    quantity: Mapped[int] = mapped_column(Integer, default=1)  # for tools/consumables bought in multiples

    # Wear / hour tracking (primarily for nozzles + hotends). hours_used is meant
    # to be incremented automatically from print activity once a printer-completion
    # hook is added; wear_limit_hours drives a due/warning indicator in the UI,
    # mirroring the existing PrinterMaintenance due/warning pattern.
    hours_used: Mapped[float] = mapped_column(Float, default=0.0)
    wear_limit_hours: Mapped[float | None] = mapped_column(Float)

    # Where this item is currently mounted, if applicable. No ORM relationship to
    # Printer on purpose (keeps this addition fully isolated from existing models);
    # join manually when needed.
    current_printer_id: Mapped[int | None] = mapped_column(ForeignKey("printers.id", ondelete="SET NULL"), index=True)
    current_extruder: Mapped[str | None] = mapped_column(String(10))  # "left" | "right", dual-nozzle printers only

    notes: Mapped[str | None] = mapped_column(String(1000))
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())

    history: Mapped[list["EquipmentHistory"]] = relationship(
        back_populates="equipment", cascade="all, delete-orphan"
    )


class EquipmentHistory(Base):
    """Audit log of install/maintenance/retirement events for an equipment item."""

    __tablename__ = "equipment_history"

    id: Mapped[int] = mapped_column(primary_key=True)
    equipment_id: Mapped[int] = mapped_column(ForeignKey("equipment.id", ondelete="CASCADE"), index=True)
    # installed | removed | maintenance | hours_added | note | retired
    event_type: Mapped[str] = mapped_column(String(30))
    hours_at_event: Mapped[float] = mapped_column(Float, default=0.0)
    notes: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    equipment: Mapped["Equipment"] = relationship(back_populates="history")
