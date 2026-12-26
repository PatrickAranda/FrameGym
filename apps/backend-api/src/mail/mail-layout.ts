/**
 * Estándar visual de correos FrameGym (v2: claro/oscuro + móvil).
 *
 * - Tema claro por defecto, con estilos en línea (lo que ve cualquier cliente).
 * - Tema oscuro con `@media (prefers-color-scheme: dark)` para los clientes que
 *   lo informan (Apple Mail, iOS Mail, Outlook, Samsung Mail...). Gmail no lo
 *   informa: en modo oscuro aplica su propia inversión de colores, por eso la
 *   cabecera usa un degradado como imagen de fondo, que Gmail no invierte, y la
 *   marca se mantiene azul noche y dorada en ambos temas.
 * - Responsivo con `@media (max-width: 600px)`: Gmail móvil sí respeta estas
 *   reglas de ancho. Si un cliente borra el <style>, el diseño en línea sigue
 *   funcionando a ancho fluido.
 *
 * Las reglas del <style> usan solo clases y `!important` porque así lo exige
 * Gmail. Todo texto variable pasa por `esc()` antes de entrar al HTML.
 */

export const esc = (s: unknown) =>
  (typeof s === 'string' ? s : s == null ? '' : String(s as string)).replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ] as string,
  );

/** Formato de dinero chileno: $12.990 */
export const clp = (n: unknown) =>
  `$${Math.round(Number(n) || 0).toLocaleString('es-CL')}`;

/** Paleta clara (en línea) y oscura (por clase). */
export const LIGHT = {
  bg: '#eef1f6',
  card: '#ffffff',
  panel: '#f6f8fc',
  quote: '#f8fafc',
  foot: '#f8fafc',
  border: '#e3e8f0',
  heading: '#0f172a',
  text: '#334155',
  muted: '#64748b',
  faint: '#94a3b8',
} as const;

export const DARK = {
  bg: '#050a18',
  card: '#0b1122',
  panel: '#111a33',
  quote: '#050a18',
  foot: '#080e1f',
  border: '#1e2a4a',
  heading: '#ffffff',
  text: '#e2e8f0',
  muted: '#94a3b8',
  faint: '#64748b',
} as const;

export const BRAND = {
  navy: '#0b1122',
  gold: '#fbbf24',
  font: "'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
} as const;

/**
 * Cada tono tiene un color de relleno (barras, botones, bordes) y un color de
 * texto legible sobre blanco. En oscuro el texto usa el relleno, que ya es claro.
 */
export const TONES = {
  brand: { fill: '#fbbf24', text: '#a16207' },
  info: { fill: '#38bdf8', text: '#0369a1' },
  success: { fill: '#22c55e', text: '#15803d' },
  warning: { fill: '#f97316', text: '#c2410c' },
  danger: { fill: '#ef4444', text: '#b91c1c' },
  atlas: { fill: '#a78bfa', text: '#6d28d9' },
} as const;
export type Tone = keyof typeof TONES;

const tt = (tone: Tone) => `fg-tt-${tone}`;

const P = `margin:0 0 14px;font-size:15px;line-height:1.65;color:${LIGHT.text}`;

// ---------------------------------------------------------------------------
// Hoja de estilos compartida (tema oscuro + móvil)
// ---------------------------------------------------------------------------

const toneDarkRules = (Object.keys(TONES) as Tone[])
  .map((t) => `.${tt(t)}{color:${TONES[t].fill} !important}`)
  .join('\n');

const darkRules = `.fg-body{background-color:${DARK.bg} !important}
.fg-card{background-color:${DARK.card} !important;border-color:${DARK.border} !important}
.fg-panel{background-color:${DARK.panel} !important;border-color:${DARK.border} !important}
.fg-quote{background-color:${DARK.quote} !important;border-color:${DARK.border} !important}
.fg-foot{background-color:${DARK.foot} !important;border-color:${DARK.border} !important}
.fg-bgp{background-color:${DARK.panel} !important}
.fg-bgq{background-color:${DARK.quote} !important}
.fg-bd{border-color:${DARK.border} !important}
.fg-h{color:${DARK.heading} !important}
.fg-t{color:${DARK.text} !important}
.fg-m{color:${DARK.muted} !important}
.fg-f{color:${DARK.faint} !important}
.fg-digit{background-color:${DARK.bg} !important}
${toneDarkRules}`;

/** Las mismas reglas con los prefijos que usa Outlook.com en modo oscuro. */
const outlookDark = darkRules
  .split('\n')
  .map((r) =>
    /background-color/.test(r) ? `[data-ogsb] ${r}` : `[data-ogsc] ${r}`,
  )
  .join('\n');

/** Hoja de estilos de todos los correos. Exportada para las vistas previas. */
export const DARK_MEDIA = '@media (prefers-color-scheme: dark)';

const STYLE = `<style>
:root{color-scheme:light dark;supported-color-schemes:light dark}
${DARK_MEDIA}{
${darkRules}
}
${outlookDark}
@media only screen and (max-width:600px){
.fg-outer{padding:0 !important}
.fg-wrap{border-radius:0 !important;border-left:0 !important;border-right:0 !important}
.fg-pad{padding-left:18px !important;padding-right:18px !important}
.fg-h1{font-size:21px !important;line-height:1.3 !important}
.fg-dept{font-size:10px !important;letter-spacing:1px !important}
.fg-logo{font-size:19px !important}
.fg-lbl,.fg-val{display:block !important;width:100% !important;text-align:left !important}
.fg-lbl{padding:10px 0 0 !important;border-bottom:0 !important}
.fg-val{padding:2px 0 10px !important}
.fg-dcell{padding:0 2px !important}
.fg-digit{width:38px !important;height:48px !important;line-height:48px !important;font-size:22px !important}
.fg-btnt{width:100% !important}
.fg-btn{display:block !important;text-align:center !important}
.fg-qr{width:150px !important;height:150px !important}
}
</style>`;

// ---------------------------------------------------------------------------
// Bloques reutilizables
// ---------------------------------------------------------------------------

/** Párrafo. Acepta HTML ya escapado (usa `esc` y `strong`). */
export const p = (html: string) => `<p class="fg-t" style="${P}">${html}</p>`;

/** Texto destacado. Escapa su contenido. */
export const strong = (s: unknown) =>
  `<strong class="fg-h" style="color:${LIGHT.heading}">${esc(s)}</strong>`;

/** Texto en el color del tono (por ejemplo un enlace para copiar a mano). */
export const toned = (s: unknown, tone: Tone = 'brand') =>
  `<span class="${tt(tone)}" style="color:${TONES[tone].text};word-break:break-all">${esc(s)}</span>`;

/** Saludo estándar: "Hola Nombre," */
export const greeting = (name: unknown) =>
  `<p class="fg-h" style="margin:0 0 14px;font-size:17px;color:${LIGHT.heading}">Hola <strong>${esc(name)}</strong>,</p>`;

const sectionTitle = (title: string, tone: Tone) =>
  `<div class="${tt(tone)}" style="padding:10px 0 4px;font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:${TONES[tone].text}">${esc(title)}</div>`;

/** Ficha de datos: filas etiqueta/valor. En móvil la etiqueta queda arriba del valor. */
export const details = (
  rows: Array<
    | { label: string; value: unknown; highlight?: boolean }
    | null
    | false
    | undefined
  >,
  tone: Tone = 'brand',
  title?: string,
) => {
  const list = rows.filter(Boolean) as Array<{
    label: string;
    value: unknown;
    highlight?: boolean;
  }>;
  const body = list
    .map((row, i) => {
      const sep =
        i === list.length - 1 ? '' : `border-bottom:1px solid ${LIGHT.border};`;
      const valCls = row.highlight ? tt(tone) : 'fg-h';
      const valColor = row.highlight ? TONES[tone].text : LIGHT.heading;
      return `<tr>
        <td class="fg-lbl fg-m fg-bd" style="padding:10px 0;${sep}font-size:13px;color:${LIGHT.muted};vertical-align:top">${esc(row.label)}</td>
        <td class="fg-val ${valCls} fg-bd" style="padding:10px 0 10px 12px;${sep}font-size:14px;font-weight:700;color:${valColor};text-align:right;vertical-align:top">${esc(row.value)}</td>
      </tr>`;
    })
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="fg-panel" style="margin:6px 0 18px;background-color:${LIGHT.panel};border:1px solid ${LIGHT.border};border-left:4px solid ${TONES[tone].fill};border-radius:12px">
    <tr><td style="padding:8px 18px">
      ${title ? sectionTitle(title, tone) : ''}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${body}</table>
    </td></tr>
  </table>`;
};

/** Recuadro con un mensaje destacado (respuesta de admin, comentario del coach, etc). */
export const callout = (
  title: string,
  text: unknown,
  tone: Tone = 'brand',
  opts: { quote?: boolean; footer?: string } = {},
) => {
  const content = opts.quote ? `“${esc(text)}”` : esc(text);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="fg-quote" style="margin:6px 0 18px;background-color:${LIGHT.quote};border:1px solid ${LIGHT.border};border-left:4px solid ${TONES[tone].fill};border-radius:12px">
    <tr><td style="padding:16px 18px">
      <div class="${tt(tone)}" style="font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:${TONES[tone].text};margin-bottom:8px">${esc(title)}</div>
      <div class="fg-h" style="font-size:15px;line-height:1.6;color:${LIGHT.heading};white-space:pre-line;${opts.quote ? 'font-style:italic;' : ''}">${content}</div>
      ${opts.footer ? `<div class="${tt('success')}" style="margin-top:10px;font-size:13px;font-weight:700;color:${TONES.success.text}">${esc(opts.footer)}</div>` : ''}
    </td></tr>
  </table>`;
};

/** Texto largo libre (anuncios), respetando saltos de línea. */
export const richText = (text: unknown) =>
  `<div class="fg-t" style="margin:0 0 18px;font-size:15px;line-height:1.7;color:${LIGHT.text};white-space:pre-line">${esc(text)}</div>`;

/** Tabla de productos/ítems con cantidades y total opcional. */
export const itemsTable = (
  items: Array<{
    name: unknown;
    qty?: unknown;
    amount?: unknown;
    meta?: unknown;
  }>,
  opts: {
    title?: string;
    totals?: Array<{ label: string; value: unknown; strong?: boolean }>;
  } = {},
) => {
  const rows = items
    .map(
      (it) => `<tr>
        <td class="fg-h fg-bd" style="padding:10px 0;border-bottom:1px solid ${LIGHT.border};font-size:14px;color:${LIGHT.heading}">
          ${it.qty !== undefined ? `<span class="${tt('brand')}" style="color:${TONES.brand.text};font-weight:800">${esc(it.qty)}×</span> ` : ''}${esc(it.name)}
          ${it.meta ? `<div class="fg-m" style="font-size:12px;color:${LIGHT.muted};margin-top:2px">${esc(it.meta)}</div>` : ''}
        </td>
        <td class="fg-h fg-bd" style="padding:10px 0 10px 12px;border-bottom:1px solid ${LIGHT.border};font-size:14px;font-weight:700;color:${LIGHT.heading};text-align:right;white-space:nowrap;vertical-align:top">${it.amount !== undefined ? esc(it.amount) : ''}</td>
      </tr>`,
    )
    .join('');
  const totals = (opts.totals || [])
    .map((t) => {
      const pad = t.strong ? '14px 0 4px' : '6px 0 0';
      return `<tr>
        <td class="${t.strong ? 'fg-h' : 'fg-m'}" style="padding:${pad};font-size:${t.strong ? '15px' : '13px'};color:${t.strong ? LIGHT.heading : LIGHT.muted};font-weight:${t.strong ? '800' : '400'}">${esc(t.label)}</td>
        <td class="${t.strong ? tt('brand') : 'fg-t'}" style="padding:${pad};padding-left:12px;font-size:${t.strong ? '20px' : '13px'};color:${t.strong ? TONES.brand.text : LIGHT.text};font-weight:${t.strong ? '900' : '700'};text-align:right;white-space:nowrap">${esc(t.value)}</td>
      </tr>`;
    })
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="fg-panel" style="margin:6px 0 18px;background-color:${LIGHT.panel};border:1px solid ${LIGHT.border};border-radius:12px">
    <tr><td style="padding:8px 18px 12px">
      ${opts.title ? sectionTitle(opts.title, 'brand') : ''}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}${totals}</table>
    </td></tr>
  </table>`;
};

/** Dígitos grandes para códigos de verificación. */
export const codeBlock = (code: string, tone: Tone = 'brand') => {
  const digits = String(code)
    .split('')
    .map(
      (d) =>
        `<td class="fg-dcell" style="padding:0 4px"><div class="fg-digit ${tt(tone)}" style="width:44px;height:54px;line-height:54px;border-radius:10px;background-color:${LIGHT.panel};border:2px solid ${TONES[tone].fill};color:${TONES[tone].text};font-size:26px;font-weight:900;text-align:center;font-family:'Courier New',monospace">${esc(d)}</div></td>`,
    )
    .join('');
  return `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:22px auto"><tr>${digits}</tr></table>`;
};

/** Botón de llamada a la acción. Si no hay URL, no se dibuja. En móvil ocupa todo el ancho. */
export const button = (
  label: string,
  href?: string | null,
  tone: Tone = 'brand',
) => {
  if (!href) return '';
  return `<table role="presentation" cellpadding="0" cellspacing="0" class="fg-btnt" style="margin:8px 0 20px"><tr>
    <td style="border-radius:10px;background-color:${TONES[tone].fill}">
      <a href="${esc(href)}" target="_blank" class="fg-btn" style="display:inline-block;padding:14px 26px;font-size:15px;font-weight:800;letter-spacing:.3px;color:${BRAND.navy};text-decoration:none;border-radius:10px">${esc(label)}</a>
    </td>
  </tr></table>`;
};

/** Aviso de archivo adjunto (PDF de rutina, recetario, boleta). */
export const attachmentNote = (fileName: string, description: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="fg-bgp" style="margin:6px 0 18px;background-color:${LIGHT.panel};border:1px dashed ${BRAND.gold};border-radius:12px">
    <tr>
      <td width="56" style="padding:14px 0 14px 16px;vertical-align:middle">
        <div style="width:40px;height:48px;line-height:48px;border-radius:6px;background-color:${BRAND.gold};color:${BRAND.navy};font-size:11px;font-weight:900;text-align:center">PDF</div>
      </td>
      <td style="padding:14px 16px;vertical-align:middle">
        <div class="fg-h" style="font-size:14px;font-weight:800;color:${LIGHT.heading};word-break:break-all">${esc(fileName)}</div>
        <div class="fg-m" style="font-size:12px;color:${LIGHT.muted};margin-top:3px">${esc(description)}</div>
      </td>
    </tr>
  </table>`;

/** Pase de retiro con QR (tienda). La imagen va adjunta con `cid`. */
export const qrPass = (o: {
  cid: string;
  code: string;
  place: string;
  address?: string;
}) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="fg-bgq" style="margin:6px 0 18px;background-color:${LIGHT.quote};border:2px dashed ${BRAND.gold};border-radius:14px">
    <tr><td align="center" style="padding:20px">
      <div class="${tt('brand')}" style="font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:${TONES.brand.text}">Pase de retiro en sucursal</div>
      <div class="fg-t" style="font-size:14px;color:${LIGHT.text};margin:8px 0 14px;line-height:1.5">Muestra este QR en el punto de retiro de ${strong(o.place)}${o.address ? `<br>${esc(o.address)}` : ''}</div>
      <img src="cid:${esc(o.cid)}" alt="QR de retiro" width="176" height="176" class="fg-qr" style="display:block;width:176px;height:176px;border-radius:10px;background-color:#ffffff;padding:6px;border:1px solid ${LIGHT.border}" />
      <div class="fg-h" style="margin-top:12px;font-size:18px;font-weight:900;letter-spacing:3px;color:${LIGHT.heading};font-family:'Courier New',monospace">${esc(o.code)}</div>
    </td></tr>
  </table>`;

/** Imagen a todo el ancho de la tarjeta. */
export const image = (src: string, alt: string) =>
  `<img src="${esc(src)}" alt="${esc(alt)}" width="544" style="display:block;width:100%;max-width:100%;height:auto;max-height:320px;object-fit:cover;border-radius:12px;margin:6px 0 18px;border:0" />`;

/** Texto pequeño y gris para aclaraciones. */
export const note = (html: string) =>
  `<p class="fg-m" style="margin:0 0 12px;font-size:13px;line-height:1.6;color:${LIGHT.muted}">${html}</p>`;

/** Lista de pasos numerados. */
export const steps = (items: string[], tone: Tone = 'brand') =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 18px">${items
    .map(
      (s, i) => `<tr>
        <td width="34" style="padding:6px 0;vertical-align:top"><div style="width:24px;height:24px;line-height:24px;border-radius:12px;background-color:${TONES[tone].fill};color:${BRAND.navy};font-size:12px;font-weight:900;text-align:center">${i + 1}</div></td>
        <td class="fg-t" style="padding:8px 0 6px;font-size:14px;line-height:1.5;color:${LIGHT.text}">${esc(s)}</td>
      </tr>`,
    )
    .join('')}</table>`;

// ---------------------------------------------------------------------------
// Marco común
// ---------------------------------------------------------------------------

export interface LayoutOptions {
  /** Área que envía: "Membresías", "Tienda", "Seguridad"... */
  department: string;
  /** Texto de la etiqueta sobre el título. */
  eyebrow: string;
  title: string;
  tone?: Tone;
  /** Texto que Gmail muestra junto al asunto en la bandeja. */
  preheader?: string;
  /** Subtítulo bajo la marca (por ejemplo la sede). */
  subline?: string;
  body: string;
  /** Explica por qué llega este correo. */
  reason?: string;
}

export function layout(o: LayoutOptions): string {
  const tone = o.tone || 'brand';
  const fill = TONES[tone].fill;
  const year = new Date().getFullYear();
  // Cabecera siempre oscura: el degradado como imagen de fondo evita que Gmail la invierta.
  const headerBg = `background-color:${BRAND.navy};background-image:linear-gradient(135deg,#162447 0%,${BRAND.navy} 60%,#05070e 100%)`;
  return `<!DOCTYPE html>
<html lang="es" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no">
<title>${esc(o.title)}</title>
${STYLE}
</head>
<body class="fg-body" style="margin:0;padding:0;background-color:${LIGHT.bg};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${esc(o.preheader || o.title)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="fg-body" style="background-color:${LIGHT.bg};font-family:${BRAND.font}">
<tr><td align="center" class="fg-outer" style="padding:28px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="fg-card fg-wrap" style="max-width:600px;background-color:${LIGHT.card};border:1px solid ${LIGHT.border};border-radius:18px;overflow:hidden">
    <tr><td style="height:4px;line-height:4px;font-size:0;background-color:${fill}">&nbsp;</td></tr>
    <tr><td class="fg-pad" style="padding:22px 28px;${headerBg}">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td style="vertical-align:middle">
          <div class="fg-logo" style="font-size:22px;font-weight:900;letter-spacing:2px;color:#ffffff">FRAME<span style="color:${BRAND.gold}">GYM</span></div>
          ${o.subline ? `<div style="font-size:12px;color:#cbd5e1;margin-top:3px">${esc(o.subline)}</div>` : ''}
        </td>
        <td align="right" class="fg-dept" style="vertical-align:middle;font-size:11px;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;color:#cbd5e1">${esc(o.department)}</td>
      </tr></table>
    </td></tr>
    <tr><td class="fg-pad" style="padding:28px 28px 10px">
      <span class="${tt(tone)}" style="display:inline-block;padding:5px 12px;border-radius:999px;background-color:${fill}1f;border:1px solid ${fill};color:${TONES[tone].text};font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase">${esc(o.eyebrow)}</span>
      <h1 class="fg-h fg-h1" style="margin:16px 0 18px;font-size:24px;line-height:1.3;font-weight:900;color:${LIGHT.heading}">${esc(o.title)}</h1>
      ${o.body}
    </td></tr>
    <tr><td class="fg-pad fg-foot" style="padding:18px 28px 24px;border-top:1px solid ${LIGHT.border};background-color:${LIGHT.foot}">
      <div class="fg-h" style="font-size:13px;font-weight:800;color:${LIGHT.heading}">FrameGym <span class="fg-f" style="color:${LIGHT.faint};font-weight:400">· Centro de Entrenamiento Integral</span></div>
      ${o.reason ? `<div class="fg-m" style="font-size:12px;line-height:1.55;color:${LIGHT.muted};margin-top:8px">${esc(o.reason)}</div>` : ''}
      <div class="fg-f" style="font-size:11px;line-height:1.55;color:${LIGHT.faint};margin-top:8px">Mensaje automático, por favor no respondas a este correo. Si necesitas ayuda, escríbenos desde el Centro de Ayuda de la app. © ${year} FrameGym Chile.</div>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
}
