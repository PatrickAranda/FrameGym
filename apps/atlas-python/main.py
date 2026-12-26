# apps/atlas-python/main.py
import os
import re
import io
import json
import base64
from datetime import datetime
from typing import Any, Callable, Dict, List, Optional
from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import httpx
from google import genai
from google.genai import types

from atlas_tools import (
    NESTJS_API_URL,
    SPLIT_OPTIONS_CATALOG,
    SUPPLEMENT_SUBCATEGORIES,
    get_current_date_str,
    normalize_text,
    extract_first_name,
    fetch_store_products,
    fetch_user_cart,
    add_or_update_cart_item,
    remove_cart_item_or_clear,
    toggle_store_favorite,
    fetch_active_discount_event,
    fetch_wikimuscle_exercises,
    match_exercise_in_wikimuscle,
    build_routine_item_from_exercise,
    parse_exercise_specs_string,
    create_user_routine_in_backend,
    update_user_routine_in_backend,
    delete_user_routine_in_backend,
    fetch_user_and_admin_routines,
    fetch_membership_context,
    fetch_branches,
    is_equipment_product,
    is_supplement_product,
    build_supplement_chips,
    build_muscle_group_chips,
)
from session import require_uid
from atlas_ops import (
    OpsContext,
    build_admin_tools,
    build_staff_tools,
    build_ops_system_instruction,
)

BASE_DIR = Path(__file__).resolve().parent
BACKEND_DIR = BASE_DIR.parent / "backend-api"

app = FastAPI(
    title="Atlas & Atenea AI Agent Microservice - FrameGym",
    version="5.5.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

LAST_WORKING_MODEL: Optional[str] = None
TTS_MEMORY_CACHE: Dict[str, str] = {}

# Voces neuronales chilenas (es-CL) con ritmo natural y entonación carismática
VOICE_PROFILES: Dict[str, Dict[str, str]] = {
    "atlas": {
        "voice": "es-CL-LorenzoNeural",
        "rate": "+16%",
        "pitch": "+0Hz",
    },
    "atenea": {
        "voice": "es-CL-CatalinaNeural",
        "rate": "+16%",
        "pitch": "+2Hz",
    },
}

# Patrón completo para eliminar cualquier emoji, bandera, pictograma o flecha antes de hablar
EMOJI_AND_SYMBOL_PATTERN = re.compile(
    "["
    "\U0001F1E0-\U0001F1FF"  # Banderas
    "\U0001F300-\U0001F5FF"  # Símbolos y pictogramas
    "\U0001F600-\U0001F64F"  # Emoticones
    "\U0001F680-\U0001F6FF"  # Transporte y mapas
    "\U0001F700-\U0001F77F"  # Símbolos alquímicos
    "\U0001F780-\U0001F7FF"  # Formas geométricas extendidas
    "\U0001F800-\U0001F8FF"  # Flechas suplementarias
    "\U0001F900-\U0001F9FF"  # Pictogramas suplementarios
    "\U0001FA00-\U0001FA6F"  # Símbolos de ajedrez
    "\U0001FA70-\U0001FAFF"  # Pictogramas extendidos-A
    "\U00002600-\U000026FF"  # Símbolos misceláneos
    "\U00002700-\U000027BF"  # Dingbats (✅, ✨, etc.)
    "\U00002300-\U000023FF"  # Símbolos técnicos (⏰, ⏳, etc.)
    "\U00002B00-\U00002BFF"  # Estrellas y flechas
    "\U00002190-\U000021FF"  # Flechas estándar (→, ←)
    "\U0000FE0E-\U0000FE0F"  # Selectores de variación de emoji
    "\U0000200D"             # Zero-Width Joiner
    "\U000020E3"             # Combining Enclosing Keycap (1️⃣, 2️⃣)
    "]+",
    flags=re.UNICODE,
)


def resolve_persona(raw_persona: Optional[str]) -> str:
    return "atenea" if str(raw_persona or "").strip().lower() == "atenea" else "atlas"


def get_voice_config(persona: str) -> Dict[str, str]:
    return VOICE_PROFILES.get(resolve_persona(persona), VOICE_PROFILES["atlas"])


def build_persona_intro(persona: str, domain_label: str, first_name: str) -> str:
    if resolve_persona(persona) == "atenea":
        return (
            f"Eres Atenea, la agente personal de inteligencia artificial de FrameGym especializada en {domain_label}.\n"
            f"Tienes acento y calidez chilena natural: tu personalidad es carismática, chispeante, ingeniosa, cómplice, pícara con buen gusto y muy simpática.\n"
            f"Hablas en español de Chile cercano y natural (sin exagerar modismos forzados), celebrando los avances de **{first_name}** con buena energía, "
            f"manteniendo precisión absoluta con los datos en vivo y ejecutando siempre las herramientas correctamente.\n"
            f"Operador actual: **{first_name}** (llámalo SIEMPRE **{first_name}**, nunca uses su apellido ni 'Atleta FrameGym')."
        )
    return (
        f"Eres Atlas, la inteligencia artificial central de FrameGym especializada en {domain_label}.\n"
        f"Tienes voz y trato chileno cercano, carismático, motivador, ágil y seguro: combinas precisión táctica con buena onda y energía real de entrenador, sin sonar robótico.\n"
        f"Hablas en español de Chile natural y profesional (sin exagerar modismos forzados).\n"
        f"Operador actual: **{first_name}** (llámalo SIEMPRE **{first_name}**, nunca uses su apellido ni 'Atleta FrameGym')."
    )


class ChatHistoryItem(BaseModel):
    role: str
    text: str


class StoreChatRequest(BaseModel):
    message: str
    history: Optional[List[ChatHistoryItem]] = []
    currentBranchId: Optional[str] = ""
    userName: Optional[str] = ""
    userId: Optional[str] = ""
    agentPersona: Optional[str] = "atlas"


class RutinasChatRequest(BaseModel):
    actionType: Optional[str] = "chat"
    message: Optional[str] = ""
    targetId: Optional[str] = ""
    sourceCollection: Optional[str] = ""
    userName: Optional[str] = ""
    userId: Optional[str] = ""
    history: Optional[List[ChatHistoryItem]] = []
    agentPersona: Optional[str] = "atlas"


class MembresiaChatRequest(BaseModel):
    uid: str
    userName: Optional[str] = ""
    userEmail: Optional[str] = ""
    message: str
    history: Optional[List[ChatHistoryItem]] = []
    currentPlanName: Optional[str] = "SIN PLAN ACTIVO"
    currentBranchName: Optional[str] = "Sucursal FrameGym"
    daysRemaining: Optional[int] = None
    agentPersona: Optional[str] = "atlas"


class OpsChatRequest(BaseModel):
    message: str
    role: str = "admin"
    userName: Optional[str] = None
    history: Optional[List[ChatHistoryItem]] = None


class AudioTranscribeRequest(BaseModel):
    audioBase64: str
    mimeType: Optional[str] = "audio/webm"


class TtsSpeechRequest(BaseModel):
    text: str
    voice: Optional[str] = None
    rate: Optional[str] = None
    pitch: Optional[str] = None
    agentPersona: Optional[str] = "atlas"


def apply_jarvis_phonetics(raw_text: str) -> str:
    """
    Elimina todos los emojis/símbolos gráficos para que el TTS nunca los describa,
    limpia formato Markdown y aplica fonética natural en español de Chile.
    """
    text = EMOJI_AND_SYMBOL_PATTERN.sub(" ", raw_text or "")
    text = re.sub(r"\*\*(.*?)\*\*", r"\1", text)
    text = re.sub(r"[#*_`~>•—–]", " ", text)
    text = text.replace("×", " por ")
    text = re.sub(r"\bFrame\s*Gym\b", "Freim Yim", text, flags=re.IGNORECASE)
    text = re.sub(r"\bFrameGym\b", "Freim Yim", text, flags=re.IGNORECASE)
    text = re.sub(r"\bFrame\b", "Freim", text, flags=re.IGNORECASE)
    text = re.sub(r"\bWikiMuscle\b", "Güiki Máscol", text, flags=re.IGNORECASE)
    text = re.sub(r"\bWebpay\s*Plus\b", "Güeb pei Plus", text, flags=re.IGNORECASE)
    text = re.sub(r"\bWebpay\b", "Güeb pei", text, flags=re.IGNORECASE)
    text = re.sub(r"\bBlueExpress\b", "Blu Exprés", text, flags=re.IGNORECASE)
    text = re.sub(r"\bUpgrade\b", "ápgreid", text, flags=re.IGNORECASE)
    text = re.sub(r"\bDowngrade\b", "dáungreid", text, flags=re.IGNORECASE)
    text = re.sub(r"\bFull\s*Body\b", "Ful Bodi", text, flags=re.IGNORECASE)
    text = re.sub(r"\bUpper\s*/?\s*Lower\b", "Áper Lóuer", text, flags=re.IGNORECASE)
    text = re.sub(r"\bPush\s*/?\s*Pull\s*/?\s*Legs\b", "Push Pul Legs", text, flags=re.IGNORECASE)
    text = re.sub(r"\bStraps\b", "estraps", text, flags=re.IGNORECASE)
    text = re.sub(r"\bWhey\b", "güey", text, flags=re.IGNORECASE)
    text = re.sub(r"\$(\d[\d\.,]*)\s*CLP\b", r"\1 pesos", text, flags=re.IGNORECASE)
    text = re.sub(r"\bCLP\b", "pesos", text)
    text = re.sub(r"\n+", ". ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def split_into_speech_chunks(raw_text: str) -> List[str]:
    """
    Divide un mensaje largo en su primera oración (para reproducción instantánea)
    y el resto del mensaje.
    """
    clean = apply_jarvis_phonetics(raw_text)
    if not clean:
        return []
    parts = [p.strip() for p in re.split(r"(?<=[\.\!\?\:])\s+", clean) if p.strip()]
    if not parts:
        return [clean]
    if len(parts) == 1:
        return parts
    first_chunk = parts[0]
    if len(first_chunk) < 45 and len(parts) > 1:
        first_chunk = f"{parts[0]} {parts[1]}"
        rest = " ".join(parts[2:]).strip()
    else:
        rest = " ".join(parts[1:]).strip()
    return [first_chunk, rest] if rest else [first_chunk]


async def synthesize_edge_tts_b64(
    phonetic_text: str,
    voice_name: str = "es-CL-LorenzoNeural",
    rate_str: str = "+16%",
    pitch_str: str = "+0Hz",
) -> str:
    if not phonetic_text:
        return ""
    cache_key = f"{voice_name}|{rate_str}|{pitch_str}|{phonetic_text}"
    if cache_key in TTS_MEMORY_CACHE:
        return TTS_MEMORY_CACHE[cache_key]

    try:
        import edge_tts

        communicate = edge_tts.Communicate(
            text=phonetic_text,
            voice=voice_name,
            rate=rate_str,
            pitch=pitch_str,
        )
        audio_stream = io.BytesIO()
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                audio_stream.write(chunk["data"])

        audio_bytes = audio_stream.getvalue()
        if audio_bytes:
            b64_mp3 = f"data:audio/mp3;base64,{base64.b64encode(audio_bytes).decode('utf-8')}"
            if len(TTS_MEMORY_CACHE) > 250:
                TTS_MEMORY_CACHE.clear()
            TTS_MEMORY_CACHE[cache_key] = b64_mp3
            return b64_mp3
    except Exception as e:
        print(f"[Atlas TTS] Aviso sintetizando voz neuronal ({voice_name}): {e}")

    return ""


async def build_instant_voice_payload(
    reply_text: str,
    agent_persona: str = "atlas",
) -> Dict[str, Any]:
    """
    Pre-genera el audio de la primera oración del mensaje con el perfil TTS chileno
    del agente activo ('atlas' o 'atenea') para reproducción inmediata.
    """
    chunks = split_into_speech_chunks(reply_text)
    if not chunks:
        return {}
    vcfg = get_voice_config(agent_persona)
    first_audio = await synthesize_edge_tts_b64(
        phonetic_text=chunks[0],
        voice_name=vcfg["voice"],
        rate_str=vcfg["rate"],
        pitch_str=vcfg["pitch"],
    )
    remaining_text = chunks[1] if len(chunks) > 1 else ""
    return {
        "audioBase64": first_audio,
        "remainingSpeechText": remaining_text,
    }


def resolve_active_api_key() -> str:
    if (BACKEND_DIR / ".env").exists():
        load_dotenv(BACKEND_DIR / ".env", override=True)
    if (BASE_DIR / ".env").exists():
        load_dotenv(BASE_DIR / ".env", override=True)

    key = (os.getenv("GEMINI_API_KEY") or "").strip().strip('"').strip("'")
    if key == "TU_API_KEY_DE_GEMINI_AQUI":
        if (BACKEND_DIR / ".env").exists():
            load_dotenv(BACKEND_DIR / ".env", override=True)
            alt_key = (os.getenv("GEMINI_API_KEY") or "").strip().strip('"').strip("'")
            if alt_key and alt_key != "TU_API_KEY_DE_GEMINI_AQUI":
                return alt_key
        return ""
    return key


def get_gemini_client() -> Optional[genai.Client]:
    api_key = resolve_active_api_key()
    if not api_key:
        print("[Atlas AI] ALERTA: GEMINI_API_KEY no configurada en apps/atlas-python/.env")
        return None
    try:
        return genai.Client(api_key=api_key)
    except Exception as e:
        print(f"[Atlas AI] Error inicializando genai.Client: {e}")
        return None


def get_candidate_models() -> List[str]:
    global LAST_WORKING_MODEL
    env_model = (os.getenv("GEMINI_MODEL") or "gemini-flash-lite-latest").strip().replace("models/", "")
    if env_model in ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-3.8-pro"]:
        env_model = "gemini-flash-lite-latest"

    ordered = [
        LAST_WORKING_MODEL,
        "gemini-flash-lite-latest",
        env_model,
        "gemini-3.8-flash",
        "gemini-flash-latest",
    ]

    seen: List[str] = []
    for m in ordered:
        if m and m not in seen:
            seen.append(m)
    return seen


def try_intercept_json_tool_output(raw_text: str, tool_map: Dict[str, Callable]) -> Optional[str]:
    if "{" not in raw_text or "}" not in raw_text:
        return None

    cleaned = re.sub(r"```(?:json)?", "", raw_text, flags=re.IGNORECASE).replace("```", "").strip()
    start_idx = cleaned.find("{")
    end_idx = cleaned.rfind("}")
    if start_idx == -1 or end_idx == -1 or end_idx <= start_idx:
        return None

    try:
        data = json.loads(cleaned[start_idx : end_idx + 1])
        if not isinstance(data, dict):
            return None

        tool_name = data.get("tool") or data.get("name") or data.get("function")
        params = data.get("parameters") or data.get("args") or data.get("arguments") or {}

        if tool_name == "editar_rutina_existente_usuario" and isinstance(params, dict):
            fn = tool_map.get("editar_rutina_existente_usuario")
            if fn:
                r_id = str(params.get("nombre_o_id_rutina_actual") or params.get("rutina_id") or params.get("nombre_actual") or "")
                new_n = str(params.get("nuevo_nombre_rutina") or params.get("nombre_nuevo") or "")
                ex_arg = params.get("ejercicios_a_agregar_o_modificar") or params.get("ejercicios") or ""
                if isinstance(ex_arg, list):
                    ex_specs = []
                    for item in ex_arg:
                        if isinstance(item, dict):
                            n = item.get("nombre", "")
                            s = item.get("series", 3)
                            r = item.get("reps", 10)
                            k = item.get("kg", 0)
                            if n:
                                ex_specs.append(f"{n}:{s}x{r}x{k}")
                    ex_arg = ", ".join(ex_specs)
                rem_arg = str(params.get("ejercicios_a_quitar") or "")
                return str(fn(r_id, new_n, str(ex_arg), rem_arg))

        if tool_name and tool_name in tool_map and isinstance(params, dict):
            fn = tool_map[tool_name]
            return str(fn(**params))
    except Exception as e:
        print(f"[Atlas AI] Aviso parseando JSON interceptado: {e}")

    return None


def generate_jarvis_response(
    history_items: Optional[List[ChatHistoryItem]],
    user_message: str,
    system_instruction: str,
    tools_list: Optional[List[Callable]] = None,
    agent_persona: str = "atlas",
) -> Optional[str]:
    global LAST_WORKING_MODEL
    client = get_gemini_client()
    if not client:
        return None

    candidates = get_candidate_models()
    tool_map: Dict[str, Callable] = {fn.__name__: fn for fn in (tools_list or [])}
    temp_val = 0.35 if resolve_persona(agent_persona) == "atenea" else 0.25

    contents: List[types.Content] = []
    for h in (history_items or [])[-6:]:
        role = "user" if h.role == "user" else "model"
        if h.text and h.text.strip() and not h.text.strip().startswith("```json"):
            contents.append(types.Content(role=role, parts=[types.Part.from_text(text=h.text)]))
    contents.append(types.Content(role="user", parts=[types.Part.from_text(text=user_message)]))

    if tools_list:
        for model_name in candidates:
            try:
                res = client.models.generate_content(
                    model=model_name,
                    contents=contents,
                    config=types.GenerateContentConfig(
                        system_instruction=system_instruction,
                        tools=tools_list,
                        automatic_function_calling=types.AutomaticFunctionCallingConfig(
                            disable=True
                        ),
                        temperature=temp_val,
                    ),
                )
                LAST_WORKING_MODEL = model_name

                if getattr(res, "function_calls", None):
                    outputs: List[str] = []
                    for fc in res.function_calls:
                        fn_name = getattr(fc, "name", "")
                        fn_args = dict(getattr(fc, "args", {}) or {})
                        print(f"[{resolve_persona(agent_persona).upper()} AI] Ejecutando herramienta '{fn_name}' con args: {fn_args}")
                        if fn_name in tool_map:
                            out = tool_map[fn_name](**fn_args)
                            if out:
                                outputs.append(str(out))
                    if outputs:
                        return "\n\n".join(outputs)

                if res and res.text:
                    intercepted = try_intercept_json_tool_output(res.text, tool_map)
                    if intercepted:
                        return intercepted
                    print(f"[{resolve_persona(agent_persona).upper()} AI] Respuesta directa con {model_name}")
                    return res.text.strip()
            except Exception as err:
                print(f"[Atlas AI] Saltando {model_name}: {err}")

    for model_name in candidates:
        try:
            res = client.models.generate_content(
                model=model_name,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    temperature=temp_val,
                ),
            )
            if res and res.text:
                LAST_WORKING_MODEL = model_name
                intercepted = try_intercept_json_tool_output(res.text, tool_map)
                if intercepted:
                    return intercepted
                return res.text.strip()
        except Exception as err:
            print(f"[Atlas AI] Error en {model_name}: {err}")

    return None


def find_product_by_fuzzy_name(query_name: str, products: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    q = normalize_text(query_name)
    if not q:
        return None
    for p in products:
        p_norm = normalize_text(p.get("name", ""))
        if q == p_norm or q in p_norm or p_norm in q:
            return p

    tokens = [w for w in re.sub(r"[^a-z0-9\s]", " ", q).split() if len(w) >= 3]
    best_p = None
    best_score = 0
    for p in products:
        p_norm = normalize_text(f"{p.get('name', '')} {' '.join(p.get('tags', []))}")
        score = sum(2 if tk in normalize_text(p.get("name", "")) else (1 if tk in p_norm else 0) for tk in tokens)
        if score > best_score:
            best_score = score
            best_p = p
    return best_p if best_score > 0 else None


# =========================================================================
# 1. AGENTE ATLAS / ATENEA PARA TIENDA OFICIAL (/tienda/chatbot y /atlas/tienda)
# =========================================================================
@app.post("/tienda/chatbot")
@app.post("/atlas/tienda")
async def atlas_store_agent(
    req: StoreChatRequest,
    authorization: Optional[str] = Header(None),
):
    req.userId = require_uid(authorization)
    persona = resolve_persona(req.agentPersona)
    is_atenea = persona == "atenea"
    first_name = extract_first_name(req.userName, req.userId)
    fecha_actual = get_current_date_str()
    products = fetch_store_products()
    user_cart = fetch_user_cart(req.userId or "")
    active_event = fetch_active_discount_event()
    branches = fetch_branches()
    supplement_chips = build_supplement_chips(products)

    ui_payload: Dict[str, Any] = {
        "products": None,
        "categoryChips": None,
        "refreshCart": False,
        "refreshFavorites": False,
    }

    def buscar_suplementos_nutricionales(
        subcategoria: str,
        precio_maximo: int,
    ) -> str:
        max_p = precio_maximo if precio_maximo > 0 else 999999
        only_supps = [
            p for p in products
            if is_supplement_product(p)
            and not is_equipment_product(p)
            and int(p.get("finalPrice", p.get("price", 0))) <= max_p
        ]
        sub_norm = normalize_text(subcategoria)
        label_cat = "Suplementos Nutricionales"
        if sub_norm and sub_norm != "todos":
            for sc in SUPPLEMENT_SUBCATEGORIES:
                if sc["key"] in sub_norm or any(t in sub_norm for t in sc["terms"]):
                    label_cat = sc["label"]
                    only_supps = [
                        p for p in only_supps
                        if any(
                            t in normalize_text(f"{p.get('name', '')} {p.get('description', '')} {' '.join(p.get('tags', []))}")
                            for t in sc["terms"]
                        )
                    ]
                    break

        ui_payload["products"] = only_supps[:6]
        ui_payload["categoryChips"] = supplement_chips
        if not only_supps:
            return f"**{first_name}**, revisé el inventario en tiempo real y no hay productos en **{label_cat}** bajo **${max_p:,} CLP**."

        lines = "\n".join(
            f"• **{p.get('name')}** — **${int(p.get('finalPrice', p.get('price', 0))):,} CLP** (Stock: **{p.get('stock')} un.**)"
            for p in only_supps[:6]
        )
        if is_atenea:
            return (
                f"¡Mira qué joyitas te encontré en **{label_cat}**, **{first_name}**! Puro combustible de calidad para tus entrenos:\n\n"
                f"{lines}\n\n"
                f"Dale a **Ver Producto** si quieres revisar la ficha completa o dime cuál te mando directo al carrito:"
            )
        return (
            f"Aquí tienes nuestra selección de **{label_cat}** en **FrameGym Store**, **{first_name}** (excluyendo accesorios):\n\n"
            f"{lines}\n\n"
            f"Puedes pulsar **Ver Producto** en cualquiera de las tarjetas de abajo para abrir su ficha completa o añadirlo a tu carrito:"
        )

    def buscar_equipamiento_y_accesorios(tipo_accesorio: str) -> str:
        gear = [p for p in products if is_equipment_product(p)]
        ui_payload["products"] = gear[:6]
        lines = "\n".join(
            f"• **{p.get('name')}** — **${int(p.get('finalPrice', p.get('price', 0))):,} CLP** (Stock: **{p.get('stock')} un.**)"
            for p in gear[:6]
        )
        if is_atenea:
            return (
                f"¡A cuidar esas articulaciones como se debe, **{first_name}**! Aquí tienes el **Equipamiento y Accesorios** disponibles:\n\n"
                f"{lines}\n\n"
                f"Revisa sus fichas abajo o dime cuál sumamos a tu carrito:"
            )
        return (
            f"Aquí tienes el **Equipamiento y Accesorios** disponibles en inventario, **{first_name}**:\n\n"
            f"{lines}\n\n"
            f"Pulsa **Ver Producto** para inspeccionar su ficha técnica o agrégalos a tu carrito:"
        )

    def buscar_combos_y_promociones_con_descuento() -> str:
        promos = [
            p for p in products
            if int(p.get("effectiveDiscount") or p.get("discount") or 0) > 0
            or "combo" in normalize_text(p.get("name", ""))
            or "pack" in normalize_text(p.get("name", ""))
            or "+" in str(p.get("name", ""))
        ]
        ui_payload["products"] = promos[:6] if promos else products[:4]
        lines = "\n".join(
            f"• **{p.get('name')}** — **${int(p.get('finalPrice', p.get('price', 0))):,} CLP** "
            + (f"(-{p.get('effectiveDiscount')}% OFF)" if int(p.get("effectiveDiscount") or 0) > 0 else "(Pack Especial)")
            + f" | Stock: **{p.get('stock')} un.**"
            for p in (ui_payload["products"] or [])
        )
        if is_atenea:
            return (
                f"¡Me encanta cuando buscas buenas ofertas, **{first_name}**! Aquí tienes los **Combos y Promos** activos ahora mismo:\n\n"
                f"{lines}\n\n"
                f"¿Cuál de estas tentaciones se va a tu carrito?"
            )
        return (
            f"He filtrado los **Combos, Packs y Promociones Activas** para ti, **{first_name}**:\n\n"
            f"{lines}\n\n"
            f"Aquí tienes sus tarjetas interactivas:"
        )

    def consultar_stock_y_precio_producto(busqueda_producto: str) -> str:
        q = normalize_text(busqueda_producto)
        stop_words = {"cuantas", "cuanto", "unidades", "quedan", "stock", "precio", "tienes", "del", "las", "los", "catalogo"}
        tokens = [w for w in re.sub(r"[^a-z0-9\s]", " ", q).split() if len(w) >= 3 and w not in stop_words]
        if not tokens:
            ui_payload["products"] = products[:6]
            ui_payload["categoryChips"] = supplement_chips
            lines = "\n".join(
                f"• **{p.get('name')}**: **${int(p.get('finalPrice', p.get('price', 0))):,} CLP** (**{p.get('stock')} un.** en stock)"
                for p in products[:6]
            )
            prefix = f"¡Aquí tienes el catálogo fresquito, **{first_name}**!" if is_atenea else f"Reporte de inventario en tiempo real, **{first_name}**:"
            return f"{prefix}\n\n{lines}"

        matches = [
            p for p in products
            if any(tk in normalize_text(f"{p.get('name', '')} {p.get('description', '')} {' '.join(p.get('tags', []))}") for tk in tokens)
        ]
        if matches:
            ui_payload["products"] = matches[:6]
            lines = "\n".join(
                f"• **{p.get('name')}** — Precio: **${int(p.get('finalPrice', p.get('price', 0))):,} CLP** | Stock disponible: **{p.get('stock')} unidades**"
                for p in matches[:6]
            )
            prefix = f"¡Dato confirmado al instante, **{first_name}**!" if is_atenea else f"He verificado el stock en vivo para tu consulta, **{first_name}**:"
            return f"{prefix}\n\n{lines}"
        return f"**{first_name}**, revisé la base de datos y **'{busqueda_producto}'** no figura actualmente en el inventario de FrameGym Store."

    def agregar_producto_al_carrito(nombre_producto: str, cantidad: int) -> str:
        target = find_product_by_fuzzy_name(nombre_producto, products)
        if not target:
            return f"**{first_name}**, no encontré ningún producto llamado **'{nombre_producto}'** en el catálogo."

        qty = cantidad if cantidad > 0 else 1
        res = add_or_update_cart_item(req.userId or "", target, qty)
        if not res.get("ok"):
            return f"**{first_name}**, no pude añadir el producto al carrito: {res.get('error')}"

        ui_payload["refreshCart"] = True
        ui_payload["products"] = [target]
        unit_p = int(target.get("finalPrice", target.get("price", 0)))
        if is_atenea:
            return (
                f"¡Excelente elección, **{first_name}**! Ya te dejé **{qty} unidad(es)** de **{target.get('name')}** (**${unit_p:,} CLP** c/u) en tu **Carrito de Compras**.\n\n"
                f"Ahora llevas **{res.get('newQuantity')} unidad(es)** de este artículo. ¿Agregamos algo más o vamos cerrando el pedido?"
            )
        return (
            f"Listo, **{first_name}**. He añadido **{qty} unidad(es)** de **{target.get('name')}** (**${unit_p:,} CLP** c/u) directamente a tu **Carrito de Compras**.\n\n"
            f"Actualmente tienes **{res.get('newQuantity')} unidad(es)** de este artículo en tu carrito."
        )

    def quitar_producto_del_carrito(nombre_producto: str, vaciar_todo_el_carrito: bool) -> str:
        if vaciar_todo_el_carrito or normalize_text(nombre_producto) in ["todo", "todos", "vaciar", "limpiar"]:
            res = remove_cart_item_or_clear(req.userId or "", clear_all=True)
            if res.get("ok"):
                ui_payload["refreshCart"] = True
                if is_atenea:
                    return f"¡Listo, **{first_name}**! Dejé tu **Carrito de Compras** limpiecito y desde cero."
                return f"Orden ejecutada, **{first_name}**. He vaciado por completo tu **Carrito de Compras**."
            return f"No se pudo vaciar el carrito: {res.get('error')}"

        current_cart = fetch_user_cart(req.userId or "")
        q_norm = normalize_text(nombre_producto)
        matched_cart_item = None
        for item in current_cart:
            if q_norm in normalize_text(item.get("name", "")) or normalize_text(item.get("name", "")) in q_norm:
                matched_cart_item = item
                break

        if not matched_cart_item:
            target_prod = find_product_by_fuzzy_name(nombre_producto, products)
            if target_prod:
                res = remove_cart_item_or_clear(req.userId or "", product_id=str(target_prod.get("id")))
                if res.get("ok"):
                    ui_payload["refreshCart"] = True
                    return f"Listo, **{first_name}**. He eliminado **{target_prod.get('name')}** de tu carrito de compras."
            return f"**{first_name}**, el producto **'{nombre_producto}'** no se encontraba en tu carrito actual."

        prod_id = str(matched_cart_item.get("productId"))
        res = remove_cart_item_or_clear(req.userId or "", product_id=prod_id)
        if res.get("ok"):
            ui_payload["refreshCart"] = True
            return f"Listo, **{first_name}**. He quitado **{matched_cart_item.get('name')}** de tu **Carrito de Compras**."
        return f"No se pudo eliminar el producto del carrito: {res.get('error')}"

    def marcar_producto_favorito(nombre_producto: str) -> str:
        target = find_product_by_fuzzy_name(nombre_producto, products)
        if not target:
            return f"**{first_name}**, no encontré el producto **'{nombre_producto}'** en el catálogo oficial."

        res = toggle_store_favorite(req.userId or "", str(target.get("id")))
        if not res.get("ok"):
            return f"No se pudo actualizar el estado de favorito: {res.get('error')}"

        ui_payload["refreshFavorites"] = True
        ui_payload["products"] = [target]
        if res.get("isFavorite"):
            if is_atenea:
                return f"¡Anotado con corazón y todo, **{first_name}**! **{target.get('name')}** ya brilla en tus **Favoritos**."
            return f"Hecho, **{first_name}**. He marcado **{target.get('name')}** con el corazón en tu lista de **Mis Favoritos**."
        return f"Hecho, **{first_name}**. He desmarcado **{target.get('name')}** de tu lista de **Favoritos**."

    catalog_snapshot = [
        {
            "id": p.get("id"),
            "nombre": p.get("name"),
            "precio_final_clp": int(p.get("finalPrice", p.get("price", 0))),
            "descuento_pct": int(p.get("effectiveDiscount", 0)),
            "stock_unidades": int(p.get("stock", 0)),
            "clasificacion": "Equipamiento/Accesorio" if is_equipment_product(p) else "Suplemento Nutricional",
        }
        for p in products
    ]

    cart_snapshot = [
        {"nombre": c.get("name"), "cantidad": c.get("quantity"), "precio_unitario": c.get("price")}
        for c in user_cart
    ]

    branches_snapshot = [
        f"{b.get('Nombre')} ({b.get('Dirección')}, {b.get('Comuna')})"
        for b in branches
    ]

    persona_intro = build_persona_intro(persona, "FrameGym Store (Tienda Oficial)", first_name)

    system_instruction = f"""
{persona_intro}
FECHA Y HORA ACTUAL DEL SISTEMA: **{fecha_actual}**.

=== DATOS OFICIALES EN VIVO DE FRAMEGYM STORE (ÚNICA FUENTE DE VERDAD) ===
- Inventario completo ({len(products)} productos): {catalog_snapshot}
- Carrito de compras actual de {first_name}: {cart_snapshot if cart_snapshot else 'Carrito vacío'}
- Evento de descuento activo: {active_event.get('eventName') + ' (-' + str(active_event.get('discountPercent')) + '% OFF)' if active_event else 'Sin evento masivo hoy'}
- Sucursales oficiales para Punto de Retiro Gratis con QR: {branches_snapshot}

=== REGLAS ESTRICTAS DE EJECUCIÓN DE HERRAMIENTAS ===
1. NUNCA escribas bloques de código JSON en el chat. Ejecuta siempre la herramienta directamente.
2. Si {first_name} te pide agregar/añadir un producto al carrito, invoca `agregar_producto_al_carrito(nombre_producto, cantidad)`.
3. Si {first_name} te pide quitar/eliminar un producto del carrito o vaciarlo, invoca `quitar_producto_del_carrito(nombre_producto, vaciar_todo_el_carrito)`.
4. Si {first_name} te pide ponerle favorito / agregar a favoritos / marcar favorito un producto, invoca `marcar_producto_favorito(nombre_producto)`.
5. Para suplementos invoca `buscar_suplementos_nutricionales(subcategoria, precio_maximo)`, para accesorios invoca `buscar_equipamiento_y_accesorios(tipo_accesorio)`, para ofertas invoca `buscar_combos_y_promociones_con_descuento()` y para stock invoca `consultar_stock_y_precio_producto(busqueda_producto)`.
"""

    ai_reply = generate_jarvis_response(
        req.history,
        req.message,
        system_instruction,
        [
            buscar_suplementos_nutricionales,
            buscar_equipamiento_y_accesorios,
            buscar_combos_y_promociones_con_descuento,
            consultar_stock_y_precio_producto,
            agregar_producto_al_carrito,
            quitar_producto_del_carrito,
            marcar_producto_favorito,
        ],
        agent_persona=persona,
    )

    final_reply = ai_reply or f"**{first_name}**, hubo una breve interrupción con el motor de IA. Intenta enviar tu instrucción nuevamente."
    voice_data = await build_instant_voice_payload(final_reply, agent_persona=persona)

    return {
        "reply": final_reply,
        "agentPersona": persona,
        **voice_data,
        **({k: v for k, v in ui_payload.items() if v is not None and v is not False}),
    }


# =========================================================================
# 2. AGENTE ATLAS / ATENEA PARA RUTINAS & WIKIMUSCLE (/rutinas/framebot y /atlas/rutinas)
# =========================================================================
@app.post("/rutinas/framebot")
@app.post("/atlas/rutinas")
async def atlas_rutinas_agent(
    req: RutinasChatRequest,
    authorization: Optional[str] = Header(None),
):
    req.userId = require_uid(authorization)
    persona = resolve_persona(req.agentPersona)
    is_atenea = persona == "atenea"

    if req.actionType in ["save_reco_to_my_rutinas", "send_pdf_email"]:
        try:
            headers = {"Authorization": authorization} if authorization else {}
            async with httpx.AsyncClient(timeout=15.0) as http_client:
                res = await http_client.post(
                    f"{NESTJS_API_URL}/rutinas/framebot",
                    json=req.model_dump(),
                    headers=headers,
                )
                if res.status_code in [200, 201]:
                    data = res.json()
                    voice_data = await build_instant_voice_payload(
                        str(data.get("reply", "")),
                        agent_persona=persona,
                    )
                    return {**data, "agentPersona": persona, **voice_data}
        except Exception as e:
            return {"reply": f"No se pudo completar la acción con el servidor: {e}"}

    first_name = extract_first_name(req.userName, req.userId)
    fecha_actual = get_current_date_str()
    exercises = fetch_wikimuscle_exercises()
    routines_data = fetch_user_and_admin_routines(req.userId or "", authorization)
    my_list = routines_data["my_routines"]
    recos_list = routines_data["reco_routines"]
    muscle_chips = build_muscle_group_chips(exercises)

    ui_payload: Dict[str, Any] = {
        "exercises": None,
        "routines": None,
        "muscleGroups": None,
        "splitOptions": None,
        "refreshMyRutinas": False,
    }

    def mostrar_catalogo_grupos_musculares_wikimuscle() -> str:
        ui_payload["muscleGroups"] = muscle_chips
        if is_atenea:
            return (
                f"¡A darle con todo, **{first_name}**! Aquí tienes los **{len(muscle_chips)} grupos musculares** de **WikiMuscle** ({len(exercises)} ejercicios listos para ti).\n\n"
                f"Toca el músculo que quieres trabajar hoy y revisamos las mejores técnicas:"
            )
        return (
            f"Por supuesto, **{first_name}**. He desplegado los **{len(muscle_chips)} grupos musculares** de la biblioteca **WikiMuscle** ({len(exercises)} ejercicios indexados).\n\n"
            f"Selecciona cualquier grupo muscular aquí abajo para explorar sus fichas biomecánicas:"
        )

    def buscar_ejercicios_wikimuscle(grupo_muscular_o_nombre: str) -> str:
        q = normalize_text(grupo_muscular_o_nombre)
        alias_map = {
            "pecho": ["pectoral", "pecho", "banca", "apertura"],
            "espalda": ["lats", "espalda", "lower-back", "remo", "jalon", "dominada"],
            "hombro": ["shoulders", "delts", "hombro", "militar", "lateral"],
            "biceps": ["biceps", "curl"],
            "triceps": ["triceps", "extension", "frances", "fondo"],
            "cuadriceps": ["quads", "cuadriceps", "sentadilla", "prensa", "zancada"],
            "isquiotibiales": ["hamstrings", "isquio", "femoral", "peso muerto"],
            "gluteos": ["glutes", "gluteo", "hip thrust"],
            "gemelos": ["calves", "gemelo", "pantorrilla"],
            "abdominales": ["abs", "obliques", "abdomen", "plancha", "crunch"],
            "trapecios": ["traps", "trapecio", "encogimiento"],
        }
        search_terms = [q]
        for k, terms in alias_map.items():
            if k in q or any(t in q for t in terms):
                search_terms.extend(terms)

        matched = [
            ex for ex in exercises
            if any(t in normalize_text(f"{ex.get('nombre', '')} {ex.get('grupoMuscular', '')} {ex.get('equipamiento', '')}") for t in search_terms)
        ]
        ui_payload["exercises"] = matched[:8]
        ui_payload["muscleGroups"] = muscle_chips
        if is_atenea:
            return (
                f"¡Mira lo que encontré en **WikiMuscle**, **{first_name}**! Te traje **{len(matched)} ejercicio(s)** buenísimos.\n\n"
                f"Abre **Ver Ficha e Instrucciones** para dominar la técnica o súmalos directo a tu rutina:"
            )
        return (
            f"He localizado **{len(matched)} ejercicio(s)** en **WikiMuscle** para tu búsqueda, **{first_name}**.\n\n"
            f"Puedes pulsar **Ver Ficha e Instrucciones** para revisar su **Nombre, Descripción e Instrucciones paso a paso**, o añadirlos directamente a tu rutina:"
        )

    def mostrar_rutinas_del_usuario_o_admin(origen: str) -> str:
        if "propia" in normalize_text(origen) or "mis" in normalize_text(origen):
            ui_payload["routines"] = [
                {
                    "id": r.get("id"),
                    "nombre": r.get("nombre"),
                    "descripcion": "Tu rutina personalizada",
                    "ejerciciosCount": len(r.get("items", [])),
                    "sourceCollection": "rutinas",
                }
                for r in my_list
            ]
            return f"Aquí están tus **{len(my_list)} Rutinas Personalizadas**, **{first_name}**. Selecciona cualquiera para enviártela en **PDF a tu correo**:"
        else:
            ui_payload["routines"] = [
                {
                    "id": r.get("id"),
                    "nombre": r.get("nombre"),
                    "descripcion": r.get("descripcion", "Recomendada por Admin"),
                    "ejerciciosCount": len(r.get("items", [])),
                    "sourceCollection": "rutinas_recomendadas",
                }
                for r in recos_list
            ]
            return f"Aquí tienes las **{len(recos_list)} Rutinas Recomendadas del Administrador**, **{first_name}**. Puedes guardarlas en **Mis Rutinas** o enviarlas en **PDF a tu correo**:"

    def mostrar_catalogo_de_splits() -> str:
        ui_payload["splitOptions"] = SPLIT_OPTIONS_CATALOG
        return (
            f"Aquí tienes los **7 Splits Oficiales de Entrenamiento** en **FrameGym**, **{first_name}**:\n\n"
            "1. **Full Body (3 Días - Frecuencia 3)**\n"
            "2. **Upper / Lower (4 Días - Frecuencia 2)**\n"
            "3. **PPL: Push / Pull / Legs (3 o 6 Días)**\n"
            "4. **Arnold Split Clásico (6 Días)**\n"
            "5. **Híbrido Upper/Lower x PPL (5 Días)**\n"
            "6. **Híbrido Upper/Lower x Arnold (5 Días)**\n"
            "7. **Híbrido PPL x Arnold (6 Días)**\n\n"
            "Selecciona cualquiera de los botones de abajo para ver su planificación día por día:"
        )

    def crear_nueva_rutina_usuario(
        nombre_rutina: str,
        especificacion_ejercicios: str,
    ) -> str:
        if len(my_list) >= 5:
            return f"**{first_name}**, ya tienes el límite máximo de **5 rutinas** en **Mis Rutinas**. Indícame cuál deseas que elimine primero para crear **'{nombre_rutina}'**."

        specs = parse_exercise_specs_string(especificacion_ejercicios)
        built_items = []
        used_ids = set()

        for sp in specs:
            matched_ex = match_exercise_in_wikimuscle(sp["name"], exercises)
            if matched_ex and matched_ex.get("id") not in used_ids:
                used_ids.add(matched_ex.get("id"))
                built_items.append(
                    build_routine_item_from_exercise(
                        matched_ex,
                        series_count=sp["series"],
                        reps=sp["reps"],
                        kg=sp["kg"],
                    )
                )

        if not built_items:
            q_norm = normalize_text(f"{nombre_rutina} {especificacion_ejercicios}")
            for ex in exercises:
                if any(w in normalize_text(f"{ex.get('grupoMuscular', '')} {ex.get('nombre', '')}") for w in q_norm.split() if len(w) >= 3):
                    built_items.append(
                        build_routine_item_from_exercise(ex, 3, 10, 20)
                    )
                    if len(built_items) >= 4:
                        break

        if not built_items:
            return f"**{first_name}**, no encontré coincidencias en WikiMuscle para construir la rutina con esos ejercicios."

        res = create_user_routine_in_backend(
            req.userId or "",
            authorization,
            nombre_rutina,
            built_items,
        )
        if not res.get("ok"):
            return f"**{first_name}**, no se pudo crear la rutina: {res.get('error')}"

        ui_payload["refreshMyRutinas"] = True
        resumen = "\n".join(
            f"• **{it['nombre']}** — **{len(it['series'])} series × {it['series'][0]['reps']} reps** ({it['series'][0]['kg']} kg)"
            for it in built_items
        )
        if is_atenea:
            return (
                f"¡Dicho y hecho, **{first_name}**! Te dejé lista y guardada la rutina **'{nombre_rutina}'** en **Mis Rutinas**. Ahora no hay excusas para no romperla:\n\n"
                f"{resumen}"
            )
        return (
            f"Listo, **{first_name}**. He creado y guardado la rutina **'{nombre_rutina}'** directamente en tu panel de **Mis Rutinas**:\n\n"
            f"{resumen}"
        )

    def editar_rutina_existente_usuario(
        nombre_o_id_rutina_actual: str,
        nuevo_nombre_rutina: str,
        ejercicios_a_agregar_o_modificar: str,
        ejercicios_a_quitar: str,
    ) -> str:
        q_norm = normalize_text(nombre_o_id_rutina_actual)
        target_routine = None
        for r in my_list:
            r_norm = normalize_text(r.get("nombre", ""))
            r_id = str(r.get("id", ""))
            if nombre_o_id_rutina_actual.strip() == r_id or q_norm == r_norm or q_norm in r_norm or r_norm in q_norm:
                target_routine = r
                break

        if not target_routine and len(my_list) == 1:
            target_routine = my_list[0]

        if not target_routine:
            return f"**{first_name}**, no encontré ninguna rutina llamada **'{nombre_o_id_rutina_actual}'** en tu lista actual."

        current_items = list(target_routine.get("items", []))
        changes_log = []

        rem_clean = normalize_text(ejercicios_a_quitar)
        if rem_clean and rem_clean not in ["ninguno", "none", "no", "nada"]:
            if rem_clean in ["todo", "todos", "all", "reemplazar"]:
                current_items = []
                changes_log.append("se reemplazó la lista anterior de ejercicios")
            else:
                to_remove = [normalize_text(x) for x in ejercicios_a_quitar.split(",") if x.strip()]
                before_count = len(current_items)
                current_items = [
                    it for it in current_items
                    if not any(rem in normalize_text(it.get("nombre", "")) for rem in to_remove)
                ]
                removed_n = before_count - len(current_items)
                if removed_n > 0:
                    changes_log.append(f"se eliminaron {removed_n} ejercicio(s)")

        add_clean = normalize_text(ejercicios_a_agregar_o_modificar)
        if add_clean and add_clean not in ["ninguno", "none", "no", "nada"]:
            specs = parse_exercise_specs_string(ejercicios_a_agregar_o_modificar)
            for sp in specs:
                sp_norm = normalize_text(sp["name"])
                updated_existing = False
                for existing_it in current_items:
                    ex_norm = normalize_text(existing_it.get("nombre", ""))
                    if sp_norm == ex_norm or sp_norm in ex_norm or ex_norm in sp_norm:
                        existing_it["series"] = [
                            {
                                "tipo": "efectiva",
                                "reps": sp["reps"],
                                "kg": sp["kg"],
                            }
                            for _ in range(sp["series"])
                        ]
                        updated_existing = True
                        changes_log.append(
                            f"**{existing_it.get('nombre')}** ({sp['series']}×{sp['reps']} con {sp['kg']} kg)"
                        )
                        break

                if not updated_existing:
                    matched_ex = match_exercise_in_wikimuscle(sp["name"], exercises)
                    if matched_ex:
                        current_items.append(
                            build_routine_item_from_exercise(
                                matched_ex,
                                series_count=sp["series"],
                                reps=sp["reps"],
                                kg=sp["kg"],
                            )
                        )
                        changes_log.append(
                            f"**{matched_ex.get('nombre')}** ({sp['series']}×{sp['reps']} con {sp['kg']} kg)"
                        )

        final_name = (
            nuevo_nombre_rutina.strip()
            if nuevo_nombre_rutina and nuevo_nombre_rutina.strip() and normalize_text(nuevo_nombre_rutina) not in ["ninguno", "igual", "mismo"]
            else target_routine.get("nombre", "Rutina")
        )
        if final_name != target_routine.get("nombre"):
            changes_log.append(f"renombrada a **'{final_name}'**")

        res = update_user_routine_in_backend(
            req.userId or "",
            authorization,
            str(target_routine.get("id")),
            final_name,
            current_items,
        )
        if not res.get("ok"):
            return f"**{first_name}**, no se pudo guardar la edición de la rutina: {res.get('error')}"

        ui_payload["refreshMyRutinas"] = True
        resumen_items = "\n".join(
            f"• **{it.get('nombre')}** — **{len(it.get('series', []))} series × {it.get('series', [{}])[0].get('reps', 10)} reps** ({it.get('series', [{}])[0].get('kg', 0)} kg)"
            for it in current_items
        )
        if is_atenea:
            return (
                f"¡Ajuste impecable, **{first_name}**! Ya dejé actualizada tu rutina **'{final_name}'** ({', '.join(changes_log) if changes_log else 'cambios guardados'}):\n\n"
                f"{resumen_items}"
            )
        return (
            f"Modificación completada, **{first_name}**. He actualizado tu rutina **'{final_name}'** en tiempo real ({', '.join(changes_log) if changes_log else 'cambios guardados'}):\n\n"
            f"{resumen_items}"
        )

    def eliminar_rutina_usuario(nombre_o_id_rutina: str) -> str:
        q_norm = normalize_text(nombre_o_id_rutina)
        target_routine = None
        for r in my_list:
            r_norm = normalize_text(r.get("nombre", ""))
            r_id = str(r.get("id", ""))
            if nombre_o_id_rutina.strip() == r_id or q_norm == r_norm or q_norm in r_norm or r_norm in q_norm:
                target_routine = r
                break

        if not target_routine:
            return f"**{first_name}**, no encontré ninguna rutina llamada **'{nombre_o_id_rutina}'** en tu panel de **Mis Rutinas**."

        res = delete_user_routine_in_backend(
            req.userId or "",
            authorization,
            str(target_routine.get("id")),
        )
        if not res.get("ok"):
            return f"No se pudo eliminar la rutina: {res.get('error')}"

        ui_payload["refreshMyRutinas"] = True
        if is_atenea:
            return f"¡Listo, **{first_name}**! Borré **'{target_routine.get('nombre')}'** de **Mis Rutinas** para hacer espacio a algo aún mejor."
        return f"Orden ejecutada, **{first_name}**. He eliminado la rutina **'{target_routine.get('nombre')}'** de tu panel de **Mis Rutinas**."

    my_routines_summary = [
        {
            "id": r.get("id"),
            "nombre": r.get("nombre"),
            "ejercicios": [
                {
                    "nombre": i.get("nombre"),
                    "series": len(i.get("series", [])),
                    "reps": i.get("series", [{}])[0].get("reps", 10) if i.get("series") else 10,
                    "kg": i.get("series", [{}])[0].get("kg", 0) if i.get("series") else 0,
                }
                for i in r.get("items", [])
            ],
        }
        for r in my_list
    ]
    admin_routines_summary = [
        {"nombre": r.get("nombre"), "descripcion": r.get("descripcion"), "cantidad_ejercicios": len(r.get("items", []))}
        for r in recos_list
    ]

    persona_intro = build_persona_intro(persona, "Entrenamiento, Rutinas y WikiMuscle", first_name)

    system_instruction = f"""
{persona_intro}
FECHA Y HORA ACTUAL DEL SISTEMA: **{fecha_actual}**.

=== DATOS OFICIALES EN VIVO DE RUTINAS Y WIKIMUSCLE (ÚNICA FUENTE DE VERDAD) ===
- Rutinas propias guardadas de {first_name} ({len(my_list)} de máximo 5): {my_routines_summary}
- Rutinas recomendadas por el Administrador ({len(recos_list)}): {admin_routines_summary}
- Total de ejercicios en WikiMuscle: {len(exercises)} distribuidos en: {[(m['label'], m['count']) for m in muscle_chips]}

=== REGLAS ESTRICTAS DE EJECUCIÓN DE HERRAMIENTAS ===
1. JAMÁS escribas bloques de código JSON en tu respuesta. Invoca SIEMPRE la función de herramienta directamente.
2. Si {first_name} te pide CREAR una nueva rutina, invoca `crear_nueva_rutina_usuario(nombre_rutina, especificacion_ejercicios)` usando el formato `'Ejercicio 1:SeriesxRepsxKg, Ejercicio 2:SeriesxRepsxKg'`.
3. Si {first_name} te pide EDITAR o MODIFICAR una de sus rutinas (cambiarle el nombre, cambiar series/reps/kilos, agregar ejercicios o reemplazar los actuales), invoca `editar_rutina_existente_usuario(nombre_o_id_rutina_actual, nuevo_nombre_rutina, ejercicios_a_agregar_o_modificar, ejercicios_a_quitar)`. Si quiere reemplazar toda la lista de ejercicios por unos nuevos, envía `ejercicios_a_quitar='todos'`.
4. Si {first_name} te pide ELIMINAR o BORRAR una rutina, invoca `eliminar_rutina_usuario(nombre_o_id_rutina)`.
"""

    ai_reply = generate_jarvis_response(
        req.history,
        req.message or "",
        system_instruction,
        [
            mostrar_catalogo_grupos_musculares_wikimuscle,
            buscar_ejercicios_wikimuscle,
            mostrar_rutinas_del_usuario_o_admin,
            mostrar_catalogo_de_splits,
            crear_nueva_rutina_usuario,
            editar_rutina_existente_usuario,
            eliminar_rutina_usuario,
        ],
        agent_persona=persona,
    )

    final_reply = ai_reply or f"**{first_name}**, hubo una breve interrupción con el motor de IA. Intenta nuevamente."
    voice_data = await build_instant_voice_payload(final_reply, agent_persona=persona)

    return {
        "reply": final_reply,
        "agentPersona": persona,
        **voice_data,
        **({k: v for k, v in ui_payload.items() if v is not None and v is not False}),
    }


# =========================================================================
# 3. AGENTE ATLAS / ATENEA PARA MEMBRESÍAS (/membership/atlas-chat y /atlas/membresia)
# =========================================================================
@app.post("/membership/atlas-chat")
@app.post("/atlas/membresia")
async def atlas_membership_agent(
    req: MembresiaChatRequest,
    authorization: Optional[str] = Header(None),
):
    req.uid = require_uid(authorization)
    persona = resolve_persona(req.agentPersona)
    is_atenea = persona == "atenea"
    first_name = extract_first_name(req.userName, req.uid)
    fecha_actual = get_current_date_str()
    mem_ctx = fetch_membership_context(req.uid)
    branches = fetch_branches()

    user_branch = mem_ctx.get("userBranch", {}) if isinstance(mem_ctx, dict) else {}
    available_plans = mem_ctx.get("availablePlans", []) if isinstance(mem_ctx, dict) else []
    payment_history = mem_ctx.get("paymentHistory", []) if isinstance(mem_ctx, dict) else []
    upcoming_charges = mem_ctx.get("upcomingCharges", []) if isinstance(mem_ctx, dict) else []

    plan_name = user_branch.get("currentPlanName") or req.currentPlanName or "SIN PLAN ACTIVO"
    plan_price = int(user_branch.get("currentPlanPrice") or 0)
    branch_name = user_branch.get("sucursal") or req.currentBranchName or "Sucursal FrameGym"
    branch_address = user_branch.get("direccion") or "---"
    last_payment_method = user_branch.get("lastPaymentMethod") or "Webpay Plus"
    next_pay_date = user_branch.get("nextPaymentDate") or "---"
    plan_start_date = user_branch.get("planStartDate") or ""

    dias_fidelidad = 0
    if plan_start_date and plan_start_date != "---":
        try:
            dt_start = datetime.strptime(plan_start_date[:10], "%Y-%m-%d")
            dias_fidelidad = max(0, (datetime.now() - dt_start).days)
        except Exception:
            pass

    dias_faltantes_fidelidad = max(0, 365 - dias_fidelidad)

    plans_catalog_summary = []
    for p in available_plans:
        p_price = int(p.get("price", 0))
        rel = "ES SU PLAN ACTUAL" if p.get("name") == plan_name else (
            "UPGRADE DISPONIBLE DE INMEDIATO (Mayor valor)" if p_price > plan_price else (
                f"DOWNGRADE BLOQUEADO POR FIDELIDAD (Menor valor: requiere 365 días, le faltan {dias_faltantes_fidelidad} días)"
                if dias_fidelidad < 365 else "DOWNGRADE HABILITADO"
            )
        )
        plans_catalog_summary.append({
            "nombre_plan": p.get("name"),
            "precio_clp": f"${p_price:,}",
            "precio_numerico": p_price,
            "beneficios": p.get("features", []),
            "estado_para_usuario": rel,
        })

    plans_sorted_by_price = sorted(plans_catalog_summary, key=lambda x: x["precio_numerico"], reverse=True)
    most_expensive_plan = plans_sorted_by_price[0] if plans_sorted_by_price else None
    cheapest_plan = plans_sorted_by_price[-1] if plans_sorted_by_price else None

    branches_summary = [
        f"{b.get('Nombre')} (Dirección: {b.get('Dirección')}, Comuna: {b.get('Comuna')})"
        for b in branches
    ]

    ui_payload: Dict[str, Any] = {
        "actionCard": "none",
        "openPanel": None,
    }

    def abrir_formulario_cambio_sede() -> str:
        ui_payload["openPanel"] = "branch"
        if is_atenea:
            return (
                f"¡Cambiamos de aires, **{first_name}**! Ya te abrí el asistente de **Cambio de Sede** desde **{branch_name}**.\n\n"
                f"Elige tu nueva sucursal y cuéntame el motivo para dejarlo ingresado en **Soporte**."
            )
        return (
            f"Entendido, **{first_name}**. He desplegado en pantalla el asistente de **Cambio de Sede** desde **{branch_name}**.\n\n"
            f"Selecciona tu nueva sucursal de destino e ingresa el motivo para registrar el ticket en **Soporte**."
        )

    def abrir_formulario_congelamiento_medico() -> str:
        ui_payload["openPanel"] = "medical"
        if is_atenea:
            return (
                f"¡Primero la salud, **{first_name}**! Activé el asistente de **Congelamiento por Lesión Médica** para tu **{plan_name}**.\n\n"
                f"Pásame el folio del certificado, los días de reposo y la foto o PDF. Apenas Soporte lo apruebe, sumamos esos días directo a tu vencimiento (**{next_pay_date}**)."
            )
        return (
            f"Por supuesto, **{first_name}**. He activado el asistente de **Congelamiento por Lesión Médica** para tu **{plan_name}**.\n\n"
            f"Ingresa el folio del certificado, los días de reposo y adjunta la foto o PDF del examen. Al aprobarse en Soporte, los días se sumarán automáticamente a tu vencimiento (**{next_pay_date}**)."
        )

    def mostrar_atajos_renovacion_membresia() -> str:
        ui_payload["actionCard"] = "renew_Shortcut"
        intro_line = (
            f"¡Aquí tienes todas tus cartas sobre la mesa para tu **{plan_name}** (**${plan_price:,} CLP**), **{first_name}**:"
            if is_atenea
            else f"Aquí tienes el resumen operativo de gestión para tu **{plan_name}** (**${plan_price:,} CLP**), **{first_name}**:"
        )
        return (
            f"{intro_line}\n\n"
            f"• **1. Renovar mi Plan Actual:** Extiende tu vigencia desde el **{next_pay_date}** vía **Transbank Webpay Plus**, emite Boleta SII (DTE 39) y conserva tus **{dias_fidelidad} días de fidelidad**.\n"
            f"• **2. Subir de Plan (Upgrade):** Disponible de inmediato hacia **{most_expensive_plan['nombre_plan'] if most_expensive_plan else 'un plan superior'}**.\n"
            f"• **3. Bajar de Plan (Downgrade):** Requiere **365 días de fidelidad** (te faltan **{dias_faltantes_fidelidad} días**).\n"
            f"• **4. Cancelar o Solicitar Arreglo en Sede:** Puedes abrir un ticket de arreglo con **{branch_name}** sin perder tu plan o darte de baja completando el feedback."
        )

    persona_intro = build_persona_intro(persona, "Membresías y Soporte FrameGym", first_name)

    system_instruction = f"""
{persona_intro}
FECHA Y HORA ACTUAL REAL DEL SISTEMA: **{fecha_actual}**.

=== TELEMETRÍA OFICIAL EN VIVO DE LA MEMBRESÍA DE {first_name.upper()} ===
- Plan Activo Actual: **{plan_name}** (Precio pagado: **${plan_price:,} CLP**)
- Sede Actual Asignada: **{branch_name}** (Dirección: {branch_address})
- Fecha de Vencimiento del Plan: **{next_pay_date}** ({req.daysRemaining if req.daysRemaining is not None else '---'} días restantes de vigencia)
- Último Medio de Pago registrado: {last_payment_method}
- Fecha de Inicio de Antigüedad: {plan_start_date or 'Reciente'} ({dias_fidelidad} días acumulados de fidelidad; faltan {dias_faltantes_fidelidad} días para cumplir 1 año / 365 días).
- Próximos cobros proyectados: {upcoming_charges[:2]}
- Historial de pagos recientes: {payment_history[:3]}

=== CATÁLOGO OFICIAL Y ÚNICO DE PLANES DE FRAMEGYM (PROHIBIDO INVENTAR OTROS) ===
- Todos los planes existentes en FrameGym: {plans_sorted_by_price}
- Plan MÁS CARO de FrameGym: **{most_expensive_plan['nombre_plan'] if most_expensive_plan else 'N/A'}** con un valor de **{most_expensive_plan['precio_clp'] if most_expensive_plan else 'N/A'}**
- Plan MÁS ECONÓMICO de FrameGym: **{cheapest_plan['nombre_plan'] if cheapest_plan else 'N/A'}** con un valor de **{cheapest_plan['precio_clp'] if cheapest_plan else 'N/A'}**
- Sucursales Oficiales de FrameGym: {branches_summary}

=== REGLAS ESTRICTAS ANTI-ALUCINACIÓN (STRICT GROUNDING) ===
1. PROHIBIDO INVENTAR nombres de planes como "Plan Black", "Plan Gold", "Plan Smart" o cualquier otro que no esté en la lista `Todos los planes existentes en FrameGym`.
2. Si {first_name} pregunta qué día o fecha es hoy, responde SIEMPRE usando exactamente **{fecha_actual}**.
3. Si quiere cambiar de sede/sucursal, invoca `abrir_formulario_cambio_sede`.
4. Si tuvo una lesión o quiere congelar con certificado médico, invoca `abrir_formulario_congelamiento_medico`.
5. Si pregunta por las opciones de renovar, cambiar o cancelar, invoca `mostrar_atajos_renovacion_membresia`.
"""

    ai_reply = generate_jarvis_response(
        req.history,
        req.message,
        system_instruction,
        [
            abrir_formulario_cambio_sede,
            abrir_formulario_congelamiento_medico,
            mostrar_atajos_renovacion_membresia,
        ],
        agent_persona=persona,
    )

    final_reply = ai_reply or f"**{first_name}**, hubo una breve interrupción con el motor de IA. Intenta enviar tu consulta nuevamente."
    voice_data = await build_instant_voice_payload(final_reply, agent_persona=persona)

    return {
        "reply": final_reply,
        "agentPersona": persona,
        **voice_data,
        **({k: v for k, v in ui_payload.items() if v is not None}),
    }


# =========================================================================
# 4. ATLAS DE OPERACIONES PARA ADMIN Y STAFF (/atlas/operaciones)
# =========================================================================
@app.post("/atlas/operaciones")
async def atlas_ops_agent(
    req: OpsChatRequest,
    authorization: Optional[str] = Header(None),
):
    # El rol que manda el cliente solo elige el set de herramientas: el backend
    # valida el rol real con el token y nunca entrega secciones de otro rol.
    role = "staff" if str(req.role or "").strip().lower() == "staff" else "admin"
    first_name = (str(req.userName or "").strip().split(" ") or [""])[0] or (
        "Coach" if role == "staff" else "Admin"
    )
    ctx = OpsContext(authorization, role)
    ui_payload: Dict[str, Any] = {}
    tools = build_admin_tools(ctx, ui_payload) if role == "admin" else build_staff_tools(ctx, ui_payload)
    system_instruction = build_ops_system_instruction(role, first_name, get_current_date_str())

    ai_reply = generate_jarvis_response(
        req.history,
        req.message,
        system_instruction,
        tools,
        agent_persona="atlas",
    )

    return {
        "reply": ai_reply or "Tuve un problema con el motor de IA. Intenta de nuevo en unos segundos.",
        **ui_payload,
    }


# =========================================================================
# 5. TRANSCRIPCIÓN DE AUDIO Y SÍNTESIS DE VOZ NEURONAL (/atlas/transcribe y /atlas/tts)
# =========================================================================
@app.post("/atlas/transcribe")
async def atlas_transcribe_voice(req: AudioTranscribeRequest):
    global LAST_WORKING_MODEL
    client = get_gemini_client()
    if not client or not req.audioBase64:
        return {"text": ""}

    try:
        raw_b64 = req.audioBase64.split(",")[-1] if "," in req.audioBase64 else req.audioBase64
        audio_bytes = base64.b64decode(raw_b64)
    except Exception:
        return {"text": ""}

    if len(audio_bytes) < 600:
        return {"text": ""}

    mime = (req.mimeType or "audio/webm").split(";")[0].strip() or "audio/webm"
    candidates = get_candidate_models()

    prompt = (
        "Transcribe exactamente lo que dice la persona en este audio en español (Chile). "
        "Si menciona 'freim yim' o 'frame gym', escribe 'FrameGym'. "
        "Devuelve ÚNICAMENTE las palabras habladas sin comillas ni explicaciones. "
        "Si solo hay silencio o ruido, devuelve una cadena vacía."
    )

    for model_name in candidates:
        try:
            res = client.models.generate_content(
                model=model_name,
                contents=[
                    types.Content(
                        role="user",
                        parts=[
                            types.Part.from_bytes(data=audio_bytes, mime_type=mime),
                            types.Part.from_text(text=prompt),
                        ],
                    )
                ],
                config=types.GenerateContentConfig(temperature=0.0),
            )
            if res and res.text:
                LAST_WORKING_MODEL = model_name
                cleaned = res.text.strip().strip('"').strip("'")
                return {"text": cleaned}
        except Exception as err:
            print(f"[Atlas AI] Saltando transcripción en {model_name}: {err}")

    return {"text": ""}


@app.post("/atlas/tts")
async def atlas_neural_tts(req: TtsSpeechRequest):
    clean_speech = apply_jarvis_phonetics(req.text)
    if not clean_speech:
        return {"audioBase64": "", "phoneticText": ""}

    persona = resolve_persona(req.agentPersona)
    vcfg = get_voice_config(persona)

    # Si llega la voz española antigua en caché del cliente, redirigir a la voz chilena
    selected_voice = req.voice
    selected_rate = req.rate or vcfg["rate"]
    selected_pitch = req.pitch or vcfg["pitch"]
    if not selected_voice or selected_voice == "es-ES-AlvaroNeural":
        selected_voice = vcfg["voice"]
        selected_rate = vcfg["rate"]
        selected_pitch = vcfg["pitch"]

    b64_mp3 = await synthesize_edge_tts_b64(
        phonetic_text=clean_speech,
        voice_name=selected_voice,
        rate_str=selected_rate,
        pitch_str=selected_pitch,
    )
    return {
        "audioBase64": b64_mp3,
        "phoneticText": clean_speech,
    }


@app.get("/health")
def health_check():
    key = resolve_active_api_key()
    return {
        "status": "ok",
        "agent": "Atlas & Atenea Python v5.5 (Chilean Charismatic Voices + No Emoji TTS)",
        "personas": VOICE_PROFILES,
        "system_date": get_current_date_str(),
        "model": LAST_WORKING_MODEL or os.getenv("GEMINI_MODEL", "gemini-flash-lite-latest"),
        "gemini_api_configured": bool(key),
        "port": 8000,
    }


if __name__ == "__main__":
    import uvicorn
    key = resolve_active_api_key()
    print(f"[Atlas & Atenea AI] Motor v5.5 (es-CL-LorenzoNeural / es-CL-CatalinaNeural) | API Key: {bool(key)}")
    port = int(os.getenv("PORT", "8000"))
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=port,
        reload=True,
        reload_dirs=[str(BASE_DIR)],
        reload_excludes=[".venv/*", "__pycache__/*"],
    )