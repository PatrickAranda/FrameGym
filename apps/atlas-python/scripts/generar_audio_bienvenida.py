"""Genera los audios estáticos de bienvenida de Atlas y Atenea para el landing público.

Usa las mismas voces chilenas de edge-tts que el microservicio (VOICE_PROFILES en main.py).
Los MP3 quedan en apps/web-client/public/landing/audio/ y el landing los reproduce sin
necesitar que atlas-python esté corriendo. Si no existen, el landing pide el audio a
POST /atlas/tts y, como último recurso, usa speechSynthesis del navegador.

Uso (desde la raíz del repo, con el venv de Atlas ya creado):
    Windows:      apps\\atlas-python\\.venv\\Scripts\\python.exe apps\\atlas-python\\scripts\\generar_audio_bienvenida.py
    macOS/Linux:  apps/atlas-python/.venv/bin/python apps/atlas-python/scripts/generar_audio_bienvenida.py

Mantén los textos sincronizados con WELCOME_LINES en
apps/web-client/app/components/landing/AgentWelcome.tsx (aquí van con la fonética aplicada).
"""

import asyncio
from pathlib import Path

import edge_tts

OUT_DIR = Path(__file__).resolve().parents[2] / "web-client" / "public" / "landing" / "audio"

LINES = {
    "atlas": {
        "voice": "es-CL-LorenzoNeural",
        "rate": "+16%",
        "pitch": "+0Hz",
        "text": (
            "¡Hola! Soy Atlas, bienvenido a Freim Yim. Aquí entrenas con coaches reales, "
            "clases en vivo y tu progreso medido al detalle."
        ),
    },
    "atenea": {
        "voice": "es-CL-CatalinaNeural",
        "rate": "+16%",
        "pitch": "+2Hz",
        "text": (
            "¡Y yo soy Atenea! Cuando te unas, te ayudamos por chat o por voz con tus rutinas, "
            "la tienda y tu membresía. ¡Vamos con todo!"
        ),
    },
}


async def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for persona, cfg in LINES.items():
        target = OUT_DIR / f"bienvenida-{persona}.mp3"
        await edge_tts.Communicate(
            cfg["text"], cfg["voice"], rate=cfg["rate"], pitch=cfg["pitch"]
        ).save(str(target))
        print(f"[Bienvenida] {persona}: {target} ({target.stat().st_size} bytes)")


if __name__ == "__main__":
    asyncio.run(main())
