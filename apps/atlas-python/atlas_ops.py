# apps/atlas-python/atlas_ops.py
"""
Atlas de operaciones: el asistente de las vistas de admin y staff.

Las herramientas no leen Firestore directamente. Piden al backend NestJS
(`GET /atlas-ops/context`) solo las secciones que necesitan, reenviando el
token del usuario: el backend valida el rol (admin o staff) y usa su caché
de lecturas, así que una pregunta a Atlas no gasta cuota extra si los datos
ya se leyeron hace poco. Nada se consulta si nadie le pregunta a Atlas.

Cada herramienta devuelve texto ya formateado: el modelo solo decide qué
herramienta usar y con qué filtro, los números salen de los datos reales.
"""
from typing import Any, Callable, Dict, List, Optional

import httpx

from atlas_tools import NESTJS_API_URL, normalize_text

MAX_ROWS = 8


class OpsContext:
    """Pide secciones al backend una sola vez por mensaje."""

    def __init__(self, authorization: Optional[str], expected_role: str):
        self.authorization = authorization or ""
        self.expected_role = expected_role
        self.cache: Dict[str, Any] = {}
        self.error: Optional[str] = None
        self.role: Optional[str] = None

    def get(self, section: str) -> Any:
        if section in self.cache:
            return self.cache[section]
        if not self.authorization:
            self.error = "sin_token"
            return None
        try:
            with httpx.Client(timeout=8.0) as client:
                res = client.get(
                    f"{NESTJS_API_URL}/atlas-ops/context",
                    params={"sections": section},
                    headers={"Authorization": self.authorization},
                )
            if res.status_code == 200:
                data = res.json()
                self.role = data.get("role")
                if self.role != self.expected_role:
                    # Ej.: un coach abriendo el Atlas de admin. El backend ya
                    # filtró las secciones; aquí solo damos un mensaje claro.
                    self.error = "sin_permiso"
                    return None
                value = (data.get("sections") or {}).get(section)
                self.cache[section] = value
                return value
            self.error = "sin_permiso" if res.status_code in (401, 403) else f"http_{res.status_code}"
        except Exception as e:  # backend apagado o sin red
            print(f"[Atlas Ops] Error leyendo {section}: {e}")
            self.error = "sin_conexion"
        return None


def error_text(ctx: OpsContext) -> str:
    if ctx.error == "sin_permiso":
        return "Tu cuenta no tiene permiso para ver esos datos. Si cambió tu rol, vuelve a iniciar sesión."
    if ctx.error == "sin_token":
        return "No recibí tu sesión. Recarga la página e inténtalo de nuevo."
    return "No pude conectarme con el backend de FrameGym para leer esos datos. Revisa que el servicio esté activo."


def _fmt_date(iso: Optional[str]) -> str:
    if not iso:
        return "sin fecha"
    parts = str(iso)[:10].split("-")
    if len(parts) == 3:
        return f"{parts[2]}-{parts[1]}-{parts[0]}"
    return str(iso)


def _more(total: int, shown: int) -> str:
    return f"\n_…y {total - shown} más._" if total > shown else ""


def _days_label(d: Optional[int]) -> str:
    if d is None:
        return "sin fecha"
    if d < 0:
        return f"venció hace {abs(d)} día{'s' if abs(d) != 1 else ''}"
    if d == 0:
        return "vence hoy"
    return f"vence en {d} día{'s' if d != 1 else ''}"


def _matches(query: str, *fields: Any) -> bool:
    q = normalize_text(query)
    if not q:
        return True
    hay = normalize_text(" ".join(str(f or "") for f in fields))
    return all(tok in hay for tok in q.split())


ESTADO_MAQUINA = {
    "habilitada": "operativa",
    "en_mantenimiento": "en mantención",
    "deshabilitada": "fuera de servicio",
}


# =========================================================================
# ADMIN
# =========================================================================
def build_admin_tools(ctx: OpsContext, ui: Dict[str, Any]) -> List[Callable]:
    def add_link(label: str, href: str) -> None:
        links = ui.setdefault("links", [])
        if not any(l["href"] == href for l in links):
            links.append({"label": label, "href": href})

    def resumen_operativo_del_gimnasio() -> str:
        """Resumen del estado del gimnasio hoy: socios, vencimientos, tickets, máquinas y clases."""
        r = ctx.get("resumen")
        if not isinstance(r, dict):
            return error_text(ctx)
        add_link("Usuarios", "/admin/usuarios")
        add_link("Máquinas", "/admin/maquinas")
        return (
            "**Resumen operativo de hoy**\n\n"
            f"• **Socios:** {r.get('socios', 0)} registrados, {r.get('sociosConPlan', 0)} con plan activo, "
            f"{r.get('nuevosUltimos7', 0)} nuevos en los últimos 7 días.\n"
            f"• **Membresías:** {r.get('vencenEn7', 0)} vencen en los próximos 7 días y "
            f"{r.get('vencidosUltimos7', 0)} vencieron la última semana.\n"
            f"• **Soporte:** {r.get('ticketsSoportePendientes', 0)} tickets sin responder y "
            f"{r.get('reportesMaquinaPendientes', 0)} reportes de máquinas abiertos.\n"
            f"• **Máquinas:** {r.get('maquinasEnMantenimiento', 0)} en mantención y "
            f"{r.get('maquinasDeshabilitadas', 0)} fuera de servicio, de {r.get('maquinasTotales', 0)}.\n"
            f"• **Clases:** {r.get('clasesHoy', 0)} hoy y {r.get('clasesProximos7', 0)} en los próximos 7 días.\n"
            f"• **Cuentas inactivas:** {r.get('cuentasInactivas', 0)}."
        )

    def buscar_socio(nombre_email_o_rut: str) -> str:
        """Busca socios por nombre, correo o RUT y muestra su plan, vencimiento, sucursal y estado."""
        socios = ctx.get("socios")
        if not isinstance(socios, list):
            return error_text(ctx)
        found = [s for s in socios if _matches(nombre_email_o_rut, s.get("nombre"), s.get("email"), s.get("rut"))]
        add_link("Usuarios", "/admin/usuarios")
        if not found:
            return f"No encontré socios que coincidan con **{nombre_email_o_rut}**. Prueba con el correo o el RUT."
        rows = []
        for s in found[:MAX_ROWS]:
            estado = "cuenta inactiva" if s.get("inactivo") else "cuenta activa"
            rows.append(
                f"• **{s.get('nombre')}** ({s.get('email') or 'sin correo'})\n"
                f"  {s.get('plan')} · {_days_label(s.get('diasParaVencer'))} ({_fmt_date(s.get('vencimiento'))}) · "
                f"{s.get('sucursal')} · {estado}"
            )
        head = f"Encontré **{len(found)}** socio{'s' if len(found) != 1 else ''}:\n\n"
        return head + "\n".join(rows) + _more(len(found), MAX_ROWS)

    def membresias_por_vencer(dias: int) -> str:
        """Lista las membresías que vencen dentro de los próximos `dias` días (máximo 30) y las vencidas en la última semana."""
        data = ctx.get("vencimientos")
        if not isinstance(data, list):
            return error_text(ctx)
        n = max(1, min(int(dias or 7), 30))
        proximas = [m for m in data if 0 <= (m.get("diasParaVencer") or 0) <= n]
        vencidas = [m for m in data if -7 <= (m.get("diasParaVencer") or 0) < 0]
        add_link("Membresías", "/admin/membresias")
        if not proximas and not vencidas:
            return f"No hay membresías que venzan en los próximos **{n} días** ni vencidas en la última semana."
        out = [f"**Membresías por vencer (próximos {n} días): {len(proximas)}**"]
        for m in proximas[:MAX_ROWS]:
            out.append(f"• **{m.get('nombre')}** · {m.get('plan')} · {_days_label(m.get('diasParaVencer'))} · {m.get('sucursal')}")
        if len(proximas) > MAX_ROWS:
            out.append(_more(len(proximas), MAX_ROWS).strip())
        if vencidas:
            out.append(f"\n**Vencidas la última semana: {len(vencidas)}**")
            for m in vencidas[:5]:
                out.append(f"• **{m.get('nombre')}** · {m.get('plan')} · {_days_label(m.get('diasParaVencer'))}")
            if len(vencidas) > 5:
                out.append(_more(len(vencidas), 5).strip())
        out.append("\nPuedes renovarlas a mano o contactar a estos socios desde **Membresías**.")
        return "\n".join(out)

    def estado_de_maquinas(sucursal: str) -> str:
        """Estado de las máquinas y reportes de fallas abiertos. `sucursal` filtra por nombre de sede; vacío para todas."""
        data = ctx.get("maquinas")
        if not isinstance(data, dict):
            return error_text(ctx)
        maquinas = [m for m in data.get("maquinas", []) if _matches(sucursal, m.get("sucursal"))]
        reportes = [r for r in data.get("reportesPendientes", []) if _matches(sucursal, r.get("sede"), r.get("sucursalId"))]
        add_link("Máquinas", "/admin/maquinas")
        add_link("Soporte y reportes", "/admin/reportes")
        no_ok = [m for m in maquinas if m.get("estado") != "habilitada"]
        scope = f" en **{sucursal}**" if sucursal.strip() else ""
        out = [f"**Máquinas{scope}:** {len(maquinas) - len(no_ok)} operativas de {len(maquinas)}."]
        if no_ok:
            out.append("\n**Sin operar:**")
            for m in no_ok[:MAX_ROWS]:
                out.append(f"• **{m.get('nombre')}** · {ESTADO_MAQUINA.get(m.get('estado'), m.get('estado'))} · {m.get('sucursal')}")
            if len(no_ok) > MAX_ROWS:
                out.append(_more(len(no_ok), MAX_ROWS).strip())
        if reportes:
            out.append(f"\n**Reportes de falla abiertos: {len(reportes)}**")
            for r in reportes[:MAX_ROWS]:
                out.append(f"• **{r.get('maquina')}** · {r.get('problema')} · {r.get('sede') or 'sede sin nombre'} · {_fmt_date(r.get('fecha'))}")
            if len(reportes) > MAX_ROWS:
                out.append(_more(len(reportes), MAX_ROWS).strip())
        else:
            out.append("\nNo hay reportes de falla abiertos.")
        return "\n".join(out)

    def tickets_de_soporte_pendientes() -> str:
        """Tickets de soporte que aún no tienen respuesta, del más antiguo al más nuevo."""
        data = ctx.get("soporte")
        if not isinstance(data, list):
            return error_text(ctx)
        add_link("Soporte y reportes", "/admin/reportes")
        if not data:
            return "No hay tickets de soporte pendientes. Todo respondido."
        out = [f"**Tickets sin responder: {len(data)}** (primero los más antiguos)"]
        for t in data[:MAX_ROWS]:
            out.append(f"• **{t.get('titulo')}** · {t.get('tipo')} · {t.get('usuario')} · {_fmt_date(t.get('fecha'))}")
        if len(data) > MAX_ROWS:
            out.append(_more(len(data), MAX_ROWS).strip())
        return "\n".join(out)

    def clases_y_asistencia() -> str:
        """Clases programadas para los próximos 7 días y asistencia de las clases de las últimas 2 semanas."""
        data = ctx.get("clases")
        if not isinstance(data, dict):
            return error_text(ctx)
        prox = data.get("proximas", [])
        comp = data.get("completadas", [])
        out = [f"**Próximas clases (7 días): {len(prox)}**"]
        for c in prox[:MAX_ROWS]:
            pct = round(100 * c.get("inscritos", 0) / c["cupos"]) if c.get("cupos") else 0
            out.append(
                f"• {_fmt_date(c.get('fecha'))} {c.get('hora')} · **{c.get('titulo')}** · {c.get('coach') or 'sin coach'} · "
                f"{c.get('sucursal')} · {c.get('inscritos')}/{c.get('cupos')} ({pct}%)"
            )
        if len(prox) > MAX_ROWS:
            out.append(_more(len(prox), MAX_ROWS).strip())
        if comp:
            asist = sum(c.get("asistieron", 0) for c in comp)
            insc = sum(c.get("inscritos", 0) for c in comp)
            pct = round(100 * asist / insc) if insc else 0
            out.append(f"\n**Asistencia últimas 2 semanas:** {asist} de {insc} inscritos ({pct}%) en {len(comp)} clases registradas.")
            low = sorted([c for c in comp if c.get("inscritos")], key=lambda c: c["asistieron"] / c["inscritos"])[:3]
            if low:
                out.append("Clases con menor asistencia:")
                for c in low:
                    out.append(f"• **{c.get('titulo')}** ({_fmt_date(c.get('fecha'))}) · {c.get('asistieron')}/{c.get('inscritos')} · {c.get('coach')}")
        else:
            out.append("\nNo hay asistencia registrada en las últimas 2 semanas.")
        if data.get("canceladasUltimos14"):
            out.append(f"\nClases canceladas en 14 días: **{data['canceladasUltimos14']}**.")
        return "\n".join(out)

    def preparar_borrador_de_anuncio(tipo: str, titulo: str, contenido: str) -> str:
        """Deja listo un borrador de anuncio para los socios. `tipo` es uno de: Promoción, Mantenimiento, Evento, Horario, Informativo. Escribe tú el título (máximo 60 caracteres) y el contenido (2 a 4 frases claras, sin emojis)."""
        tipos = ["Promoción", "Mantenimiento", "Evento", "Horario", "Informativo"]
        t = next((x for x in tipos if normalize_text(x) == normalize_text(tipo)), "Informativo")
        activos = ctx.get("anuncios")
        ui["draft"] = {"type": t, "title": titulo.strip()[:80], "content": contenido.strip()}
        aviso = ""
        if isinstance(activos, list) and activos:
            parecidos = [a for a in activos if _matches(" ".join(titulo.split()[:2]), a.get("titulo"))]
            if parecidos:
                aviso = f"\n\nOjo: ya hay un anuncio activo parecido: **{parecidos[0].get('titulo')}**."
        return (
            f"Te dejé este borrador de anuncio (**{t}**):\n\n"
            f"**{titulo.strip()}**\n{contenido.strip()}"
            f"{aviso}\n\nUsa **Abrir en Anuncios** para revisarlo y publicarlo."
        )

    return [
        resumen_operativo_del_gimnasio,
        buscar_socio,
        membresias_por_vencer,
        estado_de_maquinas,
        tickets_de_soporte_pendientes,
        clases_y_asistencia,
        preparar_borrador_de_anuncio,
    ]


# =========================================================================
# STAFF
# =========================================================================
def build_staff_tools(ctx: OpsContext, ui: Dict[str, Any]) -> List[Callable]:
    def resumen_de_mi_jornada() -> str:
        """Resumen del día del coach: clases de hoy, última clase, alumnos y solicitudes pendientes."""
        r = ctx.get("resumen")
        if not isinstance(r, dict):
            return error_text(ctx)
        ultima = r.get("ultimaClase") or {}
        linea_ultima = (
            f"• **Última clase:** {ultima.get('title')} · {ultima.get('attended')}/{ultima.get('enrolled')} asistieron ({ultima.get('percentage')}%).\n"
            if ultima
            else ""
        )
        return (
            f"**Tu jornada en {r.get('sucursal') or 'tu sucursal'}**\n\n"
            f"• **Hoy:** {r.get('clasesHoy', 0)} clases con {r.get('inscritosHoy', 0)} inscritos.\n"
            f"{linea_ultima}"
            f"• **Alumnos Advance:** {r.get('alumnosAdvance', 0)} (de {r.get('sociosSucursal', 0)} socios en la sede).\n"
            f"• **Solicitudes de sesión pendientes:** {r.get('solicitudesPendientes', 0)}."
        )

    def mi_agenda_de_clases() -> str:
        """Clases y sesiones del coach para los próximos 7 días, con cupos disponibles."""
        data = ctx.get("agenda")
        if not isinstance(data, list):
            return error_text(ctx)
        ui["tab"] = "clases"
        if not data:
            return "No tienes clases programadas para los próximos 7 días."
        out = [f"**Tu agenda (7 días): {len(data)}**"]
        for c in data[:MAX_ROWS]:
            llena = " · **llena**" if c.get("disponibles") == 0 else f" · {c.get('disponibles')} cupos libres"
            out.append(f"• {_fmt_date(c.get('fecha'))} {c.get('hora')} · **{c.get('titulo')}** · {c.get('sala')} · {c.get('inscritos')}/{c.get('cupos')}{llena}")
        if len(data) > MAX_ROWS:
            out.append(_more(len(data), MAX_ROWS).strip())
        return "\n".join(out)

    def asistencia_de_mis_clases() -> str:
        """Asistencia de las últimas clases del coach y las que aún no tienen asistencia registrada."""
        data = ctx.get("asistencia")
        if not isinstance(data, list):
            return error_text(ctx)
        ui["tab"] = "monitor"
        if not data:
            return "Todavía no hay clases pasadas para revisar asistencia."
        sin_registro = [c for c in data if not c.get("registrada")]
        out = ["**Asistencia de tus últimas clases**"]
        for c in data[:MAX_ROWS]:
            if c.get("registrada"):
                pct = round(100 * c["asistieron"] / c["inscritos"]) if c.get("inscritos") else 0
                out.append(f"• {_fmt_date(c.get('fecha'))} · **{c.get('titulo')}** · {c.get('asistieron')}/{c.get('inscritos')} ({pct}%) · {c.get('ausentes')} ausentes")
            else:
                out.append(f"• {_fmt_date(c.get('fecha'))} · **{c.get('titulo')}** · asistencia sin registrar")
        if sin_registro:
            out.append(f"\nTienes **{len(sin_registro)}** clase{'s' if len(sin_registro) != 1 else ''} sin asistencia registrada. Puedes pasarla en **Monitor de clases**.")
        return "\n".join(out)

    def buscar_alumno(nombre_o_email: str) -> str:
        """Busca alumnos Advance de la sucursal del coach por nombre o correo. Vacío para listarlos todos."""
        data = ctx.get("alumnos")
        if not isinstance(data, list):
            return error_text(ctx)
        ui["tab"] = "alumnos"
        found = [a for a in data if _matches(nombre_o_email, a.get("nombre"), a.get("email"))]
        if not found:
            return f"No encontré alumnos Advance que coincidan con **{nombre_o_email}** en tu sucursal."
        out = [f"**Alumnos Advance: {len(found)}**"]
        for a in found[:MAX_ROWS]:
            peso = f" · {a.get('peso')} kg" if a.get("peso") else ""
            venc = f" · vence {_fmt_date(a.get('vencimiento'))}" if a.get("vencimiento") else ""
            out.append(f"• **{a.get('nombre')}** · objetivo: {a.get('objetivo')}{peso}{venc}")
        if len(found) > MAX_ROWS:
            out.append(_more(len(found), MAX_ROWS).strip())
        return "\n".join(out)

    def solicitudes_de_sesion_pendientes() -> str:
        """Solicitudes de sesiones personales que esperan respuesta del coach."""
        data = ctx.get("solicitudes")
        if not isinstance(data, list):
            return error_text(ctx)
        ui["tab"] = "alumnos"
        if not data:
            return "No tienes solicitudes de sesión pendientes."
        out = [f"**Solicitudes pendientes: {len(data)}**"]
        for s in data[:MAX_ROWS]:
            out.append(f"• **{s.get('alumno')}** · {_fmt_date(s.get('fecha'))} {s.get('hora') or ''} · {s.get('objetivo') or 'sin detalle'}")
        out.append("\nPuedes confirmarlas o reprogramarlas desde **Alumnos**.")
        return "\n".join(out)

    def maquinas_de_mi_sede() -> str:
        """Máquinas de la sucursal del coach que no están operativas y reportes de falla abiertos."""
        data = ctx.get("maquinas")
        if not isinstance(data, dict):
            return error_text(ctx)
        maquinas = data.get("maquinas", [])
        reportes = data.get("reportesPendientes", [])
        no_ok = [m for m in maquinas if m.get("estado") != "habilitada"]
        out = [f"**Máquinas de tu sede:** {len(maquinas) - len(no_ok)} operativas de {len(maquinas)}."]
        for m in no_ok[:MAX_ROWS]:
            out.append(f"• **{m.get('nombre')}** · {ESTADO_MAQUINA.get(m.get('estado'), m.get('estado'))} · {m.get('seccion')}")
        if reportes:
            out.append(f"\nReportes de falla abiertos: **{len(reportes)}**.")
            for r in reportes[:5]:
                out.append(f"• **{r.get('maquina')}** · {r.get('problema')} · {_fmt_date(r.get('fecha'))}")
        out.append("\nÚtil para planificar la clase sin contar con esos equipos.")
        return "\n".join(out)

    return [
        resumen_de_mi_jornada,
        mi_agenda_de_clases,
        asistencia_de_mis_clases,
        buscar_alumno,
        solicitudes_de_sesion_pendientes,
        maquinas_de_mi_sede,
    ]


def build_ops_system_instruction(role: str, first_name: str, fecha_actual: str) -> str:
    if role == "admin":
        area = "la administración de FrameGym"
        tareas = """
- Resumen del día o "cómo estamos" → `resumen_operativo_del_gimnasio`.
- Buscar o consultar un socio (nombre, correo o RUT) → `buscar_socio`.
- Membresías por vencer o vencidas → `membresias_por_vencer` (usa 7 días si no dice cuántos).
- Máquinas, fallas o mantención → `estado_de_maquinas` (sucursal vacía si no la nombra).
- Tickets, reclamos o soporte pendiente → `tickets_de_soporte_pendientes`.
- Clases, ocupación o asistencia → `clases_y_asistencia`.
- Redactar un anuncio o aviso para socios → `preparar_borrador_de_anuncio` (tú escribes título y contenido).
"""
    else:
        area = "el trabajo de los coaches de FrameGym"
        tareas = """
- Resumen del día o "cómo viene mi jornada" → `resumen_de_mi_jornada`.
- Agenda, próximas clases o cupos → `mi_agenda_de_clases`.
- Asistencia o clases sin registrar → `asistencia_de_mis_clases`.
- Buscar un alumno o ver sus objetivos → `buscar_alumno` (vacío para listarlos).
- Solicitudes de sesión personal → `solicitudes_de_sesion_pendientes`.
- Máquinas de su sede → `maquinas_de_mi_sede`.
- Redactar un mensaje o aviso para alumnos: respóndelo tú directamente, breve y profesional.
"""
    return f"""
Eres Atlas, el asistente de operaciones de FrameGym para {area}.
Hablas en español de Chile, profesional, directo y breve. Sin emojis. Sin relleno.
Usuario actual: **{first_name}**.
FECHA Y HORA ACTUAL: **{fecha_actual}**.

Cómo trabajas:
{tareas}
Reglas:
1. Para cualquier dato del gimnasio usa una herramienta. Nunca inventes cifras, nombres ni fechas.
2. Si la pregunta no calza con ninguna herramienta, dilo en una frase y sugiere lo que sí puedes hacer.
3. No puedes modificar datos (asignar planes, cambiar roles, borrar). Indica en qué sección del panel se hace.
4. Si te preguntan qué puedes hacer, resume la lista de tareas en viñetas cortas.
"""
