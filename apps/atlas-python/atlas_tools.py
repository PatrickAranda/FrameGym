# apps/atlas-python/atlas_tools.py
import os
import re
import glob
import unicodedata
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional
from contextvars import ContextVar

import httpx
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
BACKEND_DIR = BASE_DIR.parent / "backend-api"
WEB_DIR = BASE_DIR.parent / "web-client"
ROOT_DIR = BASE_DIR.parent.parent

for env_path in [
    ROOT_DIR / ".env",
    WEB_DIR / ".env.local",
    WEB_DIR / ".env",
    BACKEND_DIR / ".env",
    BASE_DIR / ".env",
]:
    if env_path.exists():
        load_dotenv(env_path, override=False)

if os.getenv("GEMINI_API_KEY") in [None, "", "TU_API_KEY_DE_GEMINI_AQUI"]:
    for env_path in [BACKEND_DIR / ".env", WEB_DIR / ".env.local", ROOT_DIR / ".env"]:
        if env_path.exists():
            load_dotenv(env_path, override=True)

NESTJS_API_URL = os.getenv("NESTJS_API_URL", "http://localhost:3000").rstrip("/")

# Token de la petición en curso. El backend exige sesión para leer o cambiar
# datos del usuario, así que las herramientas lo reenvían.
_request_authorization: ContextVar[str] = ContextVar("request_authorization", default="")


def set_request_authorization(authorization: str) -> None:
    _request_authorization.set(authorization or "")


def session_headers() -> Dict[str, str]:
    token = _request_authorization.get()
    return {"Authorization": token} if token else {}


db = None
try:
    import firebase_admin
    from firebase_admin import credentials, firestore

    if not firebase_admin._apps:
        cert_loaded = False
        priv_key = os.getenv("FIREBASE_PRIVATE_KEY")
        client_email = os.getenv("FIREBASE_CLIENT_EMAIL")
        project_id = os.getenv("FIREBASE_PROJECT_ID")

        if priv_key and client_email and project_id:
            cred = credentials.Certificate({
                "type": "service_account",
                "project_id": project_id,
                "private_key": priv_key.replace("\\n", "\n"),
                "client_email": client_email,
                "token_uri": "https://oauth2.googleapis.com/token",
            })
            firebase_admin.initialize_app(cred)
            cert_loaded = True

        if not cert_loaded:
            search_patterns = [
                str(BASE_DIR / "*firebase*.json"),
                str(BASE_DIR / "serviceAccountKey.json"),
                str(BACKEND_DIR / "*firebase*.json"),
                str(BACKEND_DIR / "serviceAccountKey.json"),
                str(BACKEND_DIR / "src" / "**" / "*firebase*.json"),
            ]
            for pattern in search_patterns:
                matches = glob.glob(pattern, recursive=True)
                if matches:
                    cred = credentials.Certificate(matches[0])
                    firebase_admin.initialize_app(cred)
                    cert_loaded = True
                    break

        if cert_loaded:
            db = firestore.client()
            print("[Atlas Python] Conectado directamente a Cloud Firestore.")
except Exception as e:
    print(f"[Atlas Python] Usando puente HTTP con NestJS ({NESTJS_API_URL}): {e}")


DIAS_SEMANA = [
    "lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"
]
MESES_ANIO = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"
]


def get_current_date_str() -> str:
    now = datetime.now()
    dia_sem = DIAS_SEMANA[now.weekday()]
    mes = MESES_ANIO[now.month - 1]
    return f"{dia_sem}, {now.day} de {mes} de {now.year} ({now.strftime('%Y-%m-%d %H:%M')})"


def normalize_text(text: str) -> str:
    if not text:
        return ""
    text = str(text).lower().strip()
    return "".join(
        c for c in unicodedata.normalize("NFD", text)
        if unicodedata.category(c) != "Mn"
    )


def extract_first_name(raw_name: Optional[str], uid: Optional[str] = None) -> str:
    if uid and db:
        try:
            doc = db.collection("users").document(uid).get()
            if doc.exists:
                data = doc.to_dict() or {}
                nombre_db = str(data.get("nombre") or data.get("profile", {}).get("nombre") or "").strip()
                if nombre_db:
                    return nombre_db.split()[0]
        except Exception:
            pass

    if raw_name:
        clean = str(raw_name).strip()
        low = clean.lower()
        if clean and "atleta" not in low and "socio" not in low and "framegym" not in low and "blssd" not in low:
            return clean.split()[0]

    return "Patrick"


SUPPLEMENT_KEYWORDS = [
    "proteina", "proteinas", "whey", "iso", "isolate", "ganador", "mass", "gainer",
    "creatina", "creatinas", "monohidrato", "pre-entreno", "preentreno", "pre entreno",
    "preworkout", "vitamina", "vitaminas", "multivitaminico", "omega", "magnesio",
    "bcaa", "eaa", "aminoacido", "glutamina", "colageno", "barra", "bebida", "energetica",
]

EQUIPMENT_KEYWORDS = [
    "strap", "straps", "munequera", "munequeras", "guante", "guantes", "cinturon",
    "cinturones", "banda", "bandas", "elastica", "rodillera", "shaker", "botella",
    "bolso", "mochila", "accesorio", "accesorios", "equipamiento", "lifting",
]

SUPPLEMENT_SUBCATEGORIES = [
    {"key": "proteina", "label": "Proteínas", "terms": ["proteina", "proteinas", "whey", "iso", "isolate"]},
    {"key": "creatina", "label": "Creatinas", "terms": ["creatina", "creatinas", "monohidrato"]},
    {"key": "preentreno", "label": "Pre-Entrenos", "terms": ["pre-entreno", "preentreno", "pre entreno", "preworkout", "energetica"]},
    {"key": "ganador", "label": "Ganadores de Masa", "terms": ["ganador", "mass", "gainer"]},
    {"key": "vitamina", "label": "Vitaminas y Magnesio", "terms": ["vitamina", "vitaminas", "magnesio", "omega", "multivitaminico"]},
]

MUSCLE_DISPLAY_MAP = {
    "pectoral": "Pecho",
    "pecho": "Pecho",
    "lats": "Espalda (Dorsales)",
    "espalda": "Espalda",
    "traps": "Trapecios",
    "lower_back": "Espalda Baja",
    "lower-back": "Espalda Baja",
    "shoulders": "Hombros",
    "delts": "Hombros",
    "hombros": "Hombros",
    "biceps": "Bíceps",
    "triceps": "Tríceps",
    "forearms-front": "Antebrazos",
    "abs": "Abdominales",
    "obliques": "Oblicuos",
    "quads": "Cuádriceps",
    "cuadriceps": "Cuádriceps",
    "hamstrings": "Isquiotibiales",
    "glutes": "Glúteos",
    "adductors": "Aductores",
    "calves": "Gemelos",
}

SPLIT_OPTIONS_CATALOG = [
    {"key": "full_body", "label": "Full Body (3 Días)", "days": "3 días/sem", "queryText": "Explícame en detalle el split Full Body de 3 días"},
    {"key": "upper_lower", "label": "Upper / Lower (4 Días)", "days": "4 días/sem", "queryText": "Explícame en detalle el split Upper Lower Torso Pierna de 4 días"},
    {"key": "ppl", "label": "PPL: Push / Pull / Legs", "days": "3 o 6 días/sem", "queryText": "Explícame en detalle el split PPL Push Pull Legs"},
    {"key": "arnold", "label": "Arnold Split Clásico", "days": "6 días/sem", "queryText": "Explícame en detalle el Arnold Split clásico de 6 días"},
    {"key": "ul_ppl", "label": "Híbrido: Upper/Lower x PPL", "days": "5 días/sem", "queryText": "Explícame en detalle el split híbrido Upper Lower x PPL de 5 días"},
    {"key": "ul_arnold", "label": "Híbrido: Upper/Lower x Arnold", "days": "5 días/sem", "queryText": "Explícame en detalle el split híbrido Upper Lower x Arnold de 5 días"},
    {"key": "ppl_arnold", "label": "Híbrido: PPL x Arnold", "days": "6 días/sem", "queryText": "Explícame en detalle el split híbrido PPL x Arnold de 6 días"},
]


def fetch_store_products() -> List[Dict[str, Any]]:
    try:
        with httpx.Client(timeout=6.0) as client:
            res = client.get(f"{NESTJS_API_URL}/tienda/products")
            if res.status_code == 200:
                data = res.json()
                if isinstance(data, list):
                    return data
    except Exception:
        pass

    if db:
        snap = db.collection("products").get()
        items = []
        for doc in snap:
            d = doc.to_dict() or {}
            price = int(d.get("price", 0))
            disc = int(d.get("discount", 0))
            final_p = round(price * (1 - disc / 100)) if disc > 0 else price
            items.append({
                "id": doc.id,
                **d,
                "price": price,
                "originalPrice": price,
                "discount": disc,
                "effectiveDiscount": disc,
                "finalPrice": final_p,
                "stock": int(d.get("stock", 0)),
                "tags": d.get("tags", []),
            })
        return items
    return []


def fetch_user_cart(user_id: str) -> List[Dict[str, Any]]:
    if not user_id:
        return []
    try:
        with httpx.Client(timeout=5.0) as client:
            res = client.get(f"{NESTJS_API_URL}/tienda/cart/{user_id}", headers=session_headers())
            if res.status_code == 200 and isinstance(res.json(), list):
                return res.json()
    except Exception:
        pass

    if db:
        try:
            snap = db.collection("users").document(user_id).collection("cart").get()
            return [{"productId": d.id, **(d.to_dict() or {})} for d in snap]
        except Exception:
            pass
    return []


def add_or_update_cart_item(user_id: str, product: Dict[str, Any], quantity_to_add: int = 1) -> Dict[str, Any]:
    if not user_id:
        return {"ok": False, "error": "Usuario no identificado."}

    prod_id = str(product.get("id") or product.get("productId") or "")
    final_price = int(product.get("finalPrice") or product.get("price") or 0)
    current_cart = fetch_user_cart(user_id)
    existing = next((c for c in current_cart if str(c.get("productId")) == prod_id), None)
    new_qty = (int(existing.get("quantity", 0)) if existing else 0) + max(1, int(quantity_to_add))

    max_stock = int(product.get("stock", 99))
    if max_stock <= 0:
        return {"ok": False, "error": f"El producto {product.get('name')} está sin stock actualmente."}
    if new_qty > max_stock:
        new_qty = max_stock

    payload = {
        "productId": prod_id,
        "name": product.get("name", "Producto FrameGym"),
        "price": final_price,
        "image": product.get("imageUrl") or product.get("image") or "",
        "quantity": new_qty,
    }

    try:
        with httpx.Client(timeout=6.0) as client:
            res = client.post(f"{NESTJS_API_URL}/tienda/cart/{user_id}", json=payload, headers=session_headers())
            if res.status_code in [200, 201]:
                return {"ok": True, "item": payload, "newQuantity": new_qty}
    except Exception:
        pass

    if db:
        try:
            db.collection("users").document(user_id).collection("cart").document(prod_id).set(payload, merge=True)
            return {"ok": True, "item": payload, "newQuantity": new_qty}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    return {"ok": False, "error": "No se pudo conectar con el servicio de carrito."}


def remove_cart_item_or_clear(user_id: str, product_id: Optional[str] = None, clear_all: bool = False) -> Dict[str, Any]:
    if not user_id:
        return {"ok": False, "error": "Usuario no identificado."}

    try:
        with httpx.Client(timeout=6.0) as client:
            if clear_all:
                res = client.delete(f"{NESTJS_API_URL}/tienda/cart/{user_id}/clear", headers=session_headers())
            else:
                res = client.delete(f"{NESTJS_API_URL}/tienda/cart/{user_id}/{product_id}", headers=session_headers())
            if res.status_code in [200, 204]:
                return {"ok": True}
    except Exception:
        pass

    if db:
        try:
            cart_ref = db.collection("users").document(user_id).collection("cart")
            if clear_all:
                for doc in cart_ref.get():
                    doc.reference.delete()
            elif product_id:
                cart_ref.document(product_id).delete()
            return {"ok": True}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    return {"ok": False, "error": "No se pudo actualizar el carrito."}


def toggle_store_favorite(user_id: str, product_id: str) -> Dict[str, Any]:
    if not user_id or not product_id:
        return {"ok": False, "error": "Faltan datos de usuario o producto."}

    try:
        with httpx.Client(timeout=6.0) as client:
            res = client.post(
                f"{NESTJS_API_URL}/tienda/favorite/{user_id}",
                json={"productId": product_id},
                headers=session_headers(),
            )
            if res.status_code in [200, 201]:
                data = res.json()
                return {"ok": True, "isFavorite": data.get("isFavorite", True)}
    except Exception:
        pass

    if db:
        try:
            fav_ref = db.collection("users").document(user_id).collection("favorites").document(product_id)
            snap = fav_ref.get()
            if snap.exists:
                fav_ref.delete()
                return {"ok": True, "isFavorite": False}
            else:
                fav_ref.set({"productId": product_id, "addedAt": datetime.now()})
                return {"ok": True, "isFavorite": True}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    return {"ok": False, "error": "No se pudo actualizar favoritos."}


def fetch_active_discount_event() -> Optional[Dict[str, Any]]:
    try:
        with httpx.Client(timeout=4.0) as client:
            res = client.get(f"{NESTJS_API_URL}/tienda/discount-event")
            if res.status_code == 200:
                data = res.json()
                if isinstance(data, dict) and data.get("isCurrentlyActive"):
                    return data
    except Exception:
        pass
    return None


def fetch_wikimuscle_exercises() -> List[Dict[str, Any]]:
    try:
        with httpx.Client(timeout=6.0) as client:
            res = client.get(f"{NESTJS_API_URL}/atlasmuscular?limit=200")
            if res.status_code == 200:
                data = res.json()
                if isinstance(data, list) and len(data) > 0:
                    return data
    except Exception:
        pass

    if db:
        snap = db.collection("atlasmuscular").get()
        return [{"id": doc.id, **(doc.to_dict() or {})} for doc in snap]
    return []


def match_exercise_in_wikimuscle(query_name: str, all_exercises: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    q = normalize_text(query_name)
    if not q:
        return None

    for ex in all_exercises:
        n_norm = normalize_text(ex.get("nombre", ""))
        if q == n_norm or q in n_norm or n_norm in q:
            return ex

    tokens = [w for w in re.sub(r"[^a-z0-9\s]", " ", q).split() if len(w) >= 3]
    best_ex = None
    best_score = 0
    for ex in all_exercises:
        n_norm = normalize_text(ex.get("nombre", ""))
        g_norm = normalize_text(ex.get("grupoMuscular", ""))
        score = sum(3 if tk in n_norm else (1 if tk in g_norm else 0) for tk in tokens)
        if score > best_score:
            best_score = score
            best_ex = ex

    return best_ex if best_score > 0 else None


def build_routine_item_from_exercise(
    ex: Dict[str, Any],
    series_count: int = 3,
    reps: int = 10,
    kg: int = 20,
    tipo_serie: str = "efectiva",
) -> Dict[str, Any]:
    series_list = [
        {
            "tipo": tipo_serie,
            "reps": max(1, int(reps)),
            "kg": max(0, int(kg)),
        }
        for _ in range(max(1, min(10, int(series_count))))
    ]
    return {
        "exerciseId": ex.get("id", ""),
        "nombre": ex.get("nombre", "Ejercicio"),
        "grupoMuscular": ex.get("grupoMuscular", "general"),
        "equipamiento": ex.get("equipamiento", "General"),
        "mediaUrl": ex.get("mediaUrl", ""),
        "descripcion": ex.get("descripcion", ""),
        "series": series_list,
    }


def parse_exercise_specs_string(raw_specs: str) -> List[Dict[str, Any]]:
    """
    Convierte cadenas como:
    'Press Inclinado en Máquina:3x10x50, Press militar con barra:2x12x70, Aperturas en polea baja:3x12x0'
    o simples nombres separados por coma en objetos {name, series, reps, kg}.
    """
    if not raw_specs or not raw_specs.strip():
        return []

    parsed_list = []
    chunks = [c.strip() for c in raw_specs.split(",") if c.strip()]
    for chunk in chunks:
        # Formato Nombre:SeriesxRepsxKg o Nombre:SeriesxReps
        m = re.match(r"^(.+?)\s*[:\-]\s*(\d+)\s*[xX×]\s*(\d+)(?:\s*[xX×]\s*(\d+))?", chunk)
        if m:
            ex_name = m.group(1).strip()
            s_val = int(m.group(2))
            r_val = int(m.group(3))
            k_val = int(m.group(4)) if m.group(4) is not None else 20
            parsed_list.append({
                "name": ex_name,
                "series": max(1, min(10, s_val)),
                "reps": max(1, r_val),
                "kg": max(0, k_val),
            })
        else:
            parsed_list.append({
                "name": chunk,
                "series": 3,
                "reps": 10,
                "kg": 20,
            })
    return parsed_list


def create_user_routine_in_backend(
    uid: str,
    auth_header: Optional[str],
    nombre_rutina: str,
    items: List[Dict[str, Any]],
) -> Dict[str, Any]:
    if auth_header:
        try:
            with httpx.Client(timeout=8.0) as client:
                res = client.post(
                    f"{NESTJS_API_URL}/rutinas",
                    headers={"Authorization": auth_header},
                    json={"nombre": nombre_rutina.strip(), "items": items},
                )
                if res.status_code in [200, 201]:
                    return {"ok": True, "routine": res.json()}
                err_msg = res.json().get("message", "Error al crear rutina")
                return {"ok": False, "error": err_msg}
        except Exception:
            pass

    if db and uid:
        try:
            existing = db.collection("rutinas").where("ownerUid", "==", uid).get()
            if len(existing) >= 5:
                return {"ok": False, "error": "Máximo 5 rutinas permitidas por usuario."}
            now = datetime.now()
            doc_ref = db.collection("rutinas").add({
                "ownerUid": uid,
                "nombre": nombre_rutina.strip(),
                "items": items,
                "createdAt": now,
                "updatedAt": now,
            })
            return {"ok": True, "routine": {"id": doc_ref[1].id, "nombre": nombre_rutina.strip(), "items": items}}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    return {"ok": False, "error": "No se pudo crear la rutina en el servidor."}


def update_user_routine_in_backend(
    uid: str,
    auth_header: Optional[str],
    rutina_id: str,
    nombre_rutina: str,
    items: List[Dict[str, Any]],
) -> Dict[str, Any]:
    if auth_header:
        try:
            with httpx.Client(timeout=8.0) as client:
                res = client.put(
                    f"{NESTJS_API_URL}/rutinas/{rutina_id}",
                    headers={"Authorization": auth_header},
                    json={"nombre": nombre_rutina.strip(), "items": items},
                )
                if res.status_code in [200, 201]:
                    return {"ok": True, "routine": res.json()}
        except Exception:
            pass

    if db and uid:
        try:
            db.collection("rutinas").document(rutina_id).update({
                "nombre": nombre_rutina.strip(),
                "items": items,
                "updatedAt": datetime.now(),
            })
            return {"ok": True}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    return {"ok": False, "error": "No se pudo actualizar la rutina."}


def delete_user_routine_in_backend(
    uid: str,
    auth_header: Optional[str],
    rutina_id: str,
) -> Dict[str, Any]:
    if auth_header:
        try:
            with httpx.Client(timeout=8.0) as client:
                res = client.delete(
                    f"{NESTJS_API_URL}/rutinas/{rutina_id}",
                    headers={"Authorization": auth_header},
                )
                if res.status_code in [200, 204]:
                    return {"ok": True}
        except Exception:
            pass

    if db and uid:
        try:
            db.collection("rutinas").document(rutina_id).delete()
            return {"ok": True}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    return {"ok": False, "error": "No se pudo eliminar la rutina."}


def fetch_user_and_admin_routines(uid: str, auth_header: Optional[str] = None) -> Dict[str, List[Dict[str, Any]]]:
    my_routines: List[Dict[str, Any]] = []
    reco_routines: List[Dict[str, Any]] = []

    try:
        headers = {"Authorization": auth_header} if auth_header else {}
        with httpx.Client(timeout=6.0) as client:
            r_reco = client.get(f"{NESTJS_API_URL}/rutinas-admin/recomendadas")
            if r_reco.status_code == 200 and isinstance(r_reco.json(), list):
                reco_routines = r_reco.json()

            if auth_header:
                r_mine = client.get(f"{NESTJS_API_URL}/rutinas", headers=headers)
                if r_mine.status_code == 200 and isinstance(r_mine.json(), list):
                    my_routines = r_mine.json()
    except Exception:
        pass

    if db:
        if not reco_routines:
            try:
                snap = db.collection("rutinas_recomendadas").get()
                reco_routines = [{"id": d.id, **(d.to_dict() or {})} for d in snap]
            except Exception:
                pass
        if not my_routines and uid:
            try:
                snap = db.collection("rutinas").where("ownerUid", "==", uid).get()
                my_routines = [{"id": d.id, **(d.to_dict() or {})} for d in snap]
            except Exception:
                pass

    return {"my_routines": my_routines, "reco_routines": reco_routines}


def fetch_membership_context(uid: str) -> Dict[str, Any]:
    target_uid = uid if uid else "admin_view_dummy"
    try:
        with httpx.Client(timeout=6.0) as client:
            res = client.get(f"{NESTJS_API_URL}/membership/{target_uid}", headers=session_headers())
            if res.status_code == 200:
                data = res.json()
                if isinstance(data, dict):
                    return data
    except Exception:
        pass

    if db:
        try:
            plans_snap = db.collection("membresias").get()
            plans = []
            for d in plans_snap:
                pdata = d.to_dict() or {}
                if pdata.get("name") and pdata.get("price") is not None:
                    plans.append({
                        "id": d.id,
                        "name": str(pdata.get("name")),
                        "price": int(pdata.get("price", 0)),
                        "features": pdata.get("features", []),
                        "order": int(pdata.get("order", 99)),
                    })
            plans.sort(key=lambda x: x["order"])
            return {"availablePlans": plans, "userBranch": {}}
        except Exception:
            pass
    return {}


def fetch_branches() -> List[Dict[str, Any]]:
    try:
        with httpx.Client(timeout=5.0) as client:
            res = client.get(f"{NESTJS_API_URL}/sucursales")
            if res.status_code == 200 and isinstance(res.json(), list):
                return res.json()
    except Exception:
        pass

    if db:
        try:
            snap = db.collection("sucursales").get()
            return [{"id": d.id, **(d.to_dict() or {})} for d in snap]
        except Exception:
            pass
    return []


def is_equipment_product(p: Dict[str, Any]) -> bool:
    tags = " ".join(p.get("tags", [])) if isinstance(p.get("tags"), list) else ""
    text = normalize_text(f"{p.get('name', '')} {p.get('description', '')} {tags}")
    return any(kw in text for kw in EQUIPMENT_KEYWORDS)


def is_supplement_product(p: Dict[str, Any]) -> bool:
    tags = " ".join(p.get("tags", [])) if isinstance(p.get("tags"), list) else ""
    text = normalize_text(f"{p.get('name', '')} {p.get('description', '')} {tags}")
    if any(kw in text for kw in SUPPLEMENT_KEYWORDS):
        return True
    return not is_equipment_product(p)


def build_supplement_chips(products: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    supplements = [p for p in products if is_supplement_product(p) and not is_equipment_product(p)]
    chips = []
    for sub in SUPPLEMENT_SUBCATEGORIES:
        count = 0
        for p in supplements:
            tags = " ".join(p.get("tags", [])) if isinstance(p.get("tags"), list) else ""
            text = normalize_text(f"{p.get('name', '')} {p.get('description', '')} {tags}")
            if any(t in text for t in sub["terms"]):
                count += 1
        if count > 0:
            chips.append({
                "key": sub["key"],
                "label": sub["label"],
                "count": count,
                "queryText": f"Muéstrame los productos de la categoría {sub['label']}",
            })
    return chips


def build_muscle_group_chips(exercises: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    counts: Dict[str, Dict[str, Any]] = {}
    for ex in exercises:
        raw = str(ex.get("grupoMuscular") or "general").lower().strip()
        label = MUSCLE_DISPLAY_MAP.get(raw, raw.capitalize())
        if label not in counts:
            counts[label] = {"key": raw, "count": 0}
        counts[label]["count"] += 1

    order = [
        "Pecho", "Espalda", "Espalda (Dorsales)", "Hombros", "Bíceps",
        "Tríceps", "Cuádriceps", "Isquiotibiales", "Glúteos", "Gemelos",
        "Abdominales", "Trapecios", "Antebrazos",
    ]
    result = [
        {
            "key": info["key"],
            "label": label,
            "count": info["count"],
            "queryText": f"Muéstrame los ejercicios de {label} en WikiMuscle",
        }
        for label, info in counts.items()
    ]
    result.sort(key=lambda x: order.index(x["label"]) if x["label"] in order else 99)
    return result