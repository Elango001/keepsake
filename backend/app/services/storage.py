import base64
import hashlib
import hmac
import time
import uuid
from pathlib import Path
from typing import Literal

import httpx
from fastapi import HTTPException, status

from app.config import Settings

MediaVariant = Literal["original"]


def _safe_local_path(base_dir: Path, key: str) -> Path:
    resolved_base = base_dir.resolve()
    target = (resolved_base / key).resolve()
    if resolved_base not in target.parents and target != resolved_base:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid storage path.")
    return target


def _supabase_bucket(_bucket_kind: MediaVariant, settings: Settings) -> str:
    return settings.supabase_originals_bucket


def _supabase_auth_headers(settings: Settings, content_type: str | None = None) -> dict[str, str]:
    key = settings.effective_supabase_secret_key
    headers: dict[str, str] = {"apikey": key}
    # Legacy service_role JWTs use Bearer Authorization; new sb_secret_ keys are NOT JWTs and use apikey.
    if not key.startswith("sb_secret_"):
        headers["Authorization"] = f"Bearer {key}"
    if content_type:
        headers["Content-Type"] = content_type
    return headers


async def store_object(
    key: str,
    data: bytes,
    content_type: str,
    bucket_kind: MediaVariant,
    settings: Settings,
) -> None:
    if settings.storage_provider == "supabase":
        if not settings.supabase_url or not settings.effective_supabase_secret_key:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Supabase storage enabled without credentials.",
            )
        bucket = _supabase_bucket(bucket_kind, settings)
        url = f"{settings.supabase_url.rstrip('/')}/storage/v1/object/{bucket}/{key}"
        headers = {
            **_supabase_auth_headers(settings, content_type),
            "x-upsert": "true",
        }
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(url, content=data, headers=headers)
            if resp.status_code >= 400:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail="Failed to store object in Supabase Storage.",
                )
        return

    path = _safe_local_path(settings.local_storage_dir, f"{bucket_kind}/{key}")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


async def fetch_object(
    key: str,
    bucket_kind: MediaVariant,
    settings: Settings,
) -> bytes:
    if settings.storage_provider == "supabase":
        bucket = _supabase_bucket(bucket_kind, settings)
        url = f"{settings.supabase_url.rstrip('/')}/storage/v1/object/authenticated/{bucket}/{key}"
        headers = _supabase_auth_headers(settings)
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.get(url, headers=headers)
            if resp.status_code != 200:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored object not found.")
            return resp.content

    path = _safe_local_path(settings.local_storage_dir, f"{bucket_kind}/{key}")
    if not path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored object not found.")
    return path.read_bytes()


async def delete_object(key: str, bucket_kind: MediaVariant, settings: Settings) -> None:
    if settings.storage_provider == "supabase":
        bucket = _supabase_bucket(bucket_kind, settings)
        url = f"{settings.supabase_url.rstrip('/')}/storage/v1/object/{bucket}/{key}"
        headers = _supabase_auth_headers(settings)
        async with httpx.AsyncClient(timeout=20.0) as client:
            await client.delete(url, headers=headers)
        return

    path = _safe_local_path(settings.local_storage_dir, f"{bucket_kind}/{key}")
    if path.is_file():
        path.unlink()


def mint_media_token(
    photo_id: uuid.UUID,
    variant: Literal["watermarked", "original"],
    settings: Settings,
    ttl_seconds: int = 900,
) -> str:
    """Create an HMAC-signed token bound to a specific photo_id and variant ('watermarked' or 'original')."""
    exp = int(time.time()) + ttl_seconds
    payload = f"{photo_id}:{variant}:{exp}"
    sig = hmac.new(
        settings.media_signing_secret.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    raw = f"{payload}:{sig}".encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def verify_media_token(token: str, settings: Settings) -> tuple[uuid.UUID, Literal["watermarked", "original"]]:
    try:
        padded = token + "=" * (-len(token) % 4)
        decoded = base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8")
        photo_id_str, variant, exp_str, sig = decoded.split(":", 3)
        if variant not in ("watermarked", "original"):
            raise ValueError("Invalid variant")
        exp = int(exp_str)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid media token.") from exc

    if exp < int(time.time()):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Media token expired.")

    payload = f"{photo_id_str}:{variant}:{exp_str}"
    expected_sig = hmac.new(
        settings.media_signing_secret.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(sig, expected_sig):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid media signature.")

    try:
        return uuid.UUID(photo_id_str), variant  # type: ignore[return-value]
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Malformed photo id.") from exc


def mint_pdf_download_token(
    job_id: uuid.UUID,
    user_id: uuid.UUID,
    settings: Settings,
    ttl_seconds: int = 300,
) -> str:
    """Short-lived HMAC-signed token bound to a specific PDF export job and owner user_id."""
    exp = int(time.time()) + ttl_seconds
    payload = f"pdf:{job_id}:{user_id}:{exp}"
    sig = hmac.new(
        settings.media_signing_secret.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    raw = f"{payload}:{sig}".encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def verify_pdf_download_token(token: str, settings: Settings) -> tuple[uuid.UUID, uuid.UUID]:
    try:
        padded = token + "=" * (-len(token) % 4)
        decoded = base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8")
        prefix, job_id_str, user_id_str, exp_str, sig = decoded.split(":", 4)
        if prefix != "pdf":
            raise ValueError("Invalid prefix")
        exp = int(exp_str)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid PDF download token.") from exc

    if exp < int(time.time()):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="PDF download link expired.")

    payload = f"pdf:{job_id_str}:{user_id_str}:{exp_str}"
    expected_sig = hmac.new(
        settings.media_signing_secret.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(sig, expected_sig):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid PDF download signature.")

    try:
        return uuid.UUID(job_id_str), uuid.UUID(user_id_str)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Malformed PDF token payload.") from exc
