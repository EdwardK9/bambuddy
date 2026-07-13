"""Equipment tracking schemas (nozzles, build plates, hotends, tools, kits)."""

from datetime import datetime

from pydantic import BaseModel, Field

_CATEGORIES = "^(nozzle|build_plate|hotend|tool|kit|other)$"
_STATUSES = "^(active|retired)$"
_EXTRUDERS = "^(left|right)$"
_HISTORY_EVENTS = "^(installed|removed|maintenance|hours_added|note|retired)$"


class EquipmentBase(BaseModel):
    category: str = Field(..., pattern=_CATEGORIES)
    name: str = Field(..., min_length=1, max_length=150)
    brand: str | None = None
    model_no: str | None = None
    size: str | None = None
    barcode: str | None = None
    status: str = Field(default="active", pattern=_STATUSES)
    purchased_at: datetime | None = None
    price_paid: float | None = Field(default=None, ge=0)
    quantity: int = Field(default=1, ge=1)
    wear_limit_hours: float | None = Field(default=None, ge=0)
    current_printer_id: int | None = None
    current_extruder: str | None = Field(default=None, pattern=_EXTRUDERS)
    notes: str | None = None


class EquipmentCreate(EquipmentBase):
    pass


class EquipmentUpdate(BaseModel):
    category: str | None = Field(default=None, pattern=_CATEGORIES)
    name: str | None = Field(default=None, min_length=1, max_length=150)
    brand: str | None = None
    model_no: str | None = None
    size: str | None = None
    barcode: str | None = None
    status: str | None = Field(default=None, pattern=_STATUSES)
    purchased_at: datetime | None = None
    price_paid: float | None = Field(default=None, ge=0)
    quantity: int | None = Field(default=None, ge=1)
    wear_limit_hours: float | None = Field(default=None, ge=0)
    current_printer_id: int | None = None
    current_extruder: str | None = Field(default=None, pattern=_EXTRUDERS)
    notes: str | None = None


class EquipmentResponse(EquipmentBase):
    id: int
    hours_used: float
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class EquipmentHistoryCreate(BaseModel):
    event_type: str = Field(..., pattern=_HISTORY_EVENTS)
    # If omitted, defaults to the equipment's current hours_used at request time.
    hours_at_event: float | None = Field(default=None, ge=0)
    notes: str | None = None


class EquipmentHistoryResponse(BaseModel):
    id: int
    equipment_id: int
    event_type: str
    hours_at_event: float
    notes: str | None
    created_at: datetime

    class Config:
        from_attributes = True
