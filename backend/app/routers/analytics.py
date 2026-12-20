from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import User
from app.schemas import TrackEventRequest
from app.services.analytics import get_creator_and_validation_metrics, track_event
from app.services.auth import get_current_user, get_optional_user

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.post("/events", status_code=202)
async def capture_client_event(
    payload: TrackEventRequest,
    current_user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    await track_event(
        db,
        payload.event_name,
        user_id=current_user.id if current_user else None,
        book_id=payload.book_id,
        properties=payload.properties,
    )
    return {"status": "recorded"}


@router.get("/metrics")
async def read_metrics(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    return await get_creator_and_validation_metrics(db, current_user.id)
