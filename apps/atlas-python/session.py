# apps/atlas-python/session.py
"""Identidad del usuario: siempre sale del token de Firebase, nunca del cuerpo."""
from typing import Optional

import httpx
from fastapi import HTTPException

from atlas_tools import NESTJS_API_URL, set_request_authorization


def _verify_with_firebase(token: str) -> Optional[str]:
    """uid si Firebase está configurado y el token es válido; None si no hay Firebase."""
    try:
        import firebase_admin
        from firebase_admin import auth as firebase_auth
    except ImportError:
        return None
    if not firebase_admin._apps:
        return None
    try:
        return firebase_auth.verify_id_token(token)["uid"]
    except Exception:
        raise HTTPException(401, "Tu sesión expiró. Inicia sesión nuevamente.")


def _verify_with_backend(authorization: str) -> str:
    try:
        with httpx.Client(timeout=6.0) as client:
            res = client.get(
                f"{NESTJS_API_URL}/auth/session",
                headers={"Authorization": authorization},
            )
    except httpx.HTTPError:
        raise HTTPException(503, "No se pudo validar tu sesión. Intenta de nuevo.")
    if res.status_code != 200:
        raise HTTPException(401, "Tu sesión expiró. Inicia sesión nuevamente.")
    return str(res.json()["uid"])


def require_uid(authorization: Optional[str]) -> str:
    """
    Valida la sesión y devuelve el uid. También deja el token disponible para
    las llamadas al backend que hagan las herramientas en esta petición.
    """
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Inicia sesión para continuar.")
    uid = _verify_with_firebase(authorization[7:].strip()) or _verify_with_backend(authorization)
    set_request_authorization(authorization)
    return uid
