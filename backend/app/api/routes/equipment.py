"""Equipment inventory API — nozzles, build plates, hotends, tools, and kits.

Mirrors the CRUD/permission/websocket conventions used by
`backend/app/api/routes/inventory.py`'s Location endpoints.
"""

import logging

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.auth import RequirePermissionIfAuthEnabled
from backend.app.core.database import get_db
from backend.app.core.permissions import Permission
from backend.app.core.websocket import ws_manager
from backend.app.models.equipment import Equipment, EquipmentHistory
from backend.app.models.user import User
from backend.app.schemas.equipment import (
    EquipmentCreate,
    EquipmentHistoryCreate,
    EquipmentHistoryResponse,
    EquipmentResponse,
    EquipmentUpdate,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/equipment", tags=["equipment"])


@router.get("", response_model=list[EquipmentResponse])
async def list_equipment(
    db: AsyncSession = Depends(get_db),
    _: User | None = RequirePermissionIfAuthEnabled(Permission.EQUIPMENT_READ),
):
    """List all equipment items (nozzles, build plates, hotends, tools, kits)."""
    result = await db.execute(select(Equipment).order_by(Equipment.category, Equipment.name))
    return list(result.scalars().all())


@router.post("", response_model=EquipmentResponse, status_code=201)
async def create_equipment(
    data: EquipmentCreate,
    db: AsyncSession = Depends(get_db),
    _: User | None = RequirePermissionIfAuthEnabled(Permission.EQUIPMENT_CREATE),
):
    """Add a new equipment item to inventory."""
    item = Equipment(**data.model_dump())
    db.add(item)
    await db.commit()
    await db.refresh(item)
    await ws_manager.broadcast({"type": "equipment_changed"})
    return item


@router.get("/{equipment_id}", response_model=EquipmentResponse)
async def get_equipment(
    equipment_id: int,
    db: AsyncSession = Depends(get_db),
    _: User | None = RequirePermissionIfAuthEnabled(Permission.EQUIPMENT_READ),
):
    """Get a single equipment item."""
    item = await db.get(Equipment, equipment_id)
    if not item:
        raise HTTPException(status_code=404, detail="Equipment not found")
    return item


@router.patch("/{equipment_id}", response_model=EquipmentResponse)
async def update_equipment(
    equipment_id: int,
    data: EquipmentUpdate,
    db: AsyncSession = Depends(get_db),
    _: User | None = RequirePermissionIfAuthEnabled(Permission.EQUIPMENT_UPDATE),
):
    """Update an equipment item. Also used to assign/unassign current_printer_id."""
    item = await db.get(Equipment, equipment_id)
    if not item:
        raise HTTPException(status_code=404, detail="Equipment not found")
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(item, field, value)
    await db.commit()
    await db.refresh(item)
    await ws_manager.broadcast({"type": "equipment_changed"})
    return item


@router.delete("/{equipment_id}")
async def delete_equipment(
    equipment_id: int,
    db: AsyncSession = Depends(get_db),
    _: User | None = RequirePermissionIfAuthEnabled(Permission.EQUIPMENT_DELETE),
):
    """Delete an equipment item (its history is cascade-deleted with it)."""
    item = await db.get(Equipment, equipment_id)
    if not item:
        raise HTTPException(status_code=404, detail="Equipment not found")
    await db.delete(item)
    await db.commit()
    await ws_manager.broadcast({"type": "equipment_changed"})
    return {"status": "deleted"}


# ── History (installation / maintenance / hour log) ────────────────────────


@router.get("/{equipment_id}/history", response_model=list[EquipmentHistoryResponse])
async def list_equipment_history(
    equipment_id: int,
    db: AsyncSession = Depends(get_db),
    _: User | None = RequirePermissionIfAuthEnabled(Permission.EQUIPMENT_READ),
):
    """List the audit log for one equipment item, newest first."""
    item = await db.get(Equipment, equipment_id)
    if not item:
        raise HTTPException(status_code=404, detail="Equipment not found")
    result = await db.execute(
        select(EquipmentHistory)
        .where(EquipmentHistory.equipment_id == equipment_id)
        .order_by(EquipmentHistory.created_at.desc())
    )
    return list(result.scalars().all())


@router.post("/{equipment_id}/history", response_model=EquipmentHistoryResponse, status_code=201)
async def add_equipment_history(
    equipment_id: int,
    data: EquipmentHistoryCreate,
    db: AsyncSession = Depends(get_db),
    _: User | None = RequirePermissionIfAuthEnabled(Permission.EQUIPMENT_UPDATE),
):
    """Log an event for an equipment item.

    A "maintenance" event resets hours_used to 0 (e.g. nozzle cleaned/replaced).
    A "retired" event also flips status to retired. Manual for now — the plan is
    to have print-completion activity call this same path automatically once a
    printer/extruder is assigned via current_printer_id/current_extruder.
    """
    item = await db.get(Equipment, equipment_id)
    if not item:
        raise HTTPException(status_code=404, detail="Equipment not found")

    hours_at_event = data.hours_at_event if data.hours_at_event is not None else item.hours_used
    entry = EquipmentHistory(
        equipment_id=equipment_id,
        event_type=data.event_type,
        hours_at_event=hours_at_event,
        notes=data.notes,
    )
    db.add(entry)

    if data.event_type == "maintenance":
        item.hours_used = 0.0
    elif data.event_type == "retired":
        item.status = "retired"

    await db.commit()
    await db.refresh(entry)
    await ws_manager.broadcast({"type": "equipment_changed"})
    return entry
