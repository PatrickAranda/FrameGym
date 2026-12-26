'use client';

interface PlanoBaseSvgProps {
  pisoActual?: number;
  sucursalNombre?: string;
}

export default function PlanoBaseSvg({ pisoActual = 1, sucursalNombre = '' }: PlanoBaseSvgProps) {
  const nombre = sucursalNombre.toLowerCase();
  const isRenca = nombre.includes('renca');
  const isBatuco = nombre.includes('batuco');
  const isLasCondes = nombre.includes('las condes') || nombre.includes('condes');

  return (
    <svg
      viewBox="0 0 1000 620"
      style={{ width: '100%', height: 'auto', display: 'block', userSelect: 'none' }}
    >
      {/* Fondo General */}
      <rect width="1000" height="620" fill="#070b19" rx="14" />
      <rect x="12" y="12" width="976" height="596" fill="none" stroke="#1e293b" strokeWidth="2" rx="10" />

      {/* =========================================================
          PLANTA BAJA (PISO 1)
          ========================================================= */}
      {pisoActual === 1 ? (
        <>
          {/* Pasillos por defecto */}
          {!isBatuco && (
            <>
              <rect x="25" y="210" width="950" height="30" fill="#0d1326" />
              <rect x="480" y="25" width="40" height="570" fill="#0d1326" />
            </>
          )}

          {/* Escalera Arquitectónica Común */}
          {!isBatuco && (
            <g transform="translate(485, 215)">
              <rect width="30" height="40" fill="#111827" stroke="#334155" strokeWidth="1" rx="2" />
              <line x1="3" y1="10" x2="27" y2="10" stroke="#fbbf24" strokeWidth="1.5" />
              <line x1="3" y1="18" x2="27" y2="18" stroke="#fbbf24" strokeWidth="1.5" />
              <line x1="3" y1="26" x2="27" y2="26" stroke="#fbbf24" strokeWidth="1.5" />
              <text x="15" y="37" fill="#fbbf24" fontSize="6" fontWeight="bold" textAnchor="middle">▲ PISO 2</text>
            </g>
          )}

          {/* = 1. INDEPENDENCIA = */}
          {!isRenca && !isBatuco && !isLasCondes && (
            <>
              <rect x="25" y="45" width="430" height="150" fill="#0f172a" stroke="#334155" strokeWidth="1.5" rx="8" />
              <text x="240" y="100" fill="#94a3b8" fontSize="15" fontWeight="bold" textAnchor="middle">RECEPCIÓN & ACCESO</text>
              <rect x="260" y="115" width="180" height="65" fill="#131c38" stroke="#475569" strokeWidth="1" rx="6" />
              <text x="350" y="140" fill="#38bdf8" fontSize="11" fontWeight="bold" textAnchor="middle">📦 PUNTO DE RETIRO</text>
              <text x="350" y="158" fill="#64748b" fontSize="9" textAnchor="middle">Entrega de Pedidos / Tienda</text>

              <rect x="540" y="25" width="435" height="170" fill="#0f172a" stroke="#0ea5e9" strokeWidth="1.5" rx="8" />
              <text x="757" y="115" fill="#38bdf8" fontSize="15" fontWeight="bold" textAnchor="middle">ZONA CARDIO</text>

              <rect x="25" y="255" width="435" height="155" fill="#0f172a" stroke="#fbbf24" strokeWidth="1.5" rx="8" />
              <text x="242" y="338" fill="#fbbf24" fontSize="15" fontWeight="bold" textAnchor="middle">MUSCULACIÓN & POLEAS</text>

              <rect x="540" y="255" width="435" height="155" fill="#0f172a" stroke="#c084fc" strokeWidth="1.5" rx="8" />
              <text x="757" y="338" fill="#c084fc" fontSize="15" fontWeight="bold" textAnchor="middle">ZONA DE PIERNAS</text>

              <rect x="25" y="430" width="435" height="155" fill="#0f172a" stroke="#f43f5e" strokeWidth="1.5" rx="8" />
              <text x="242" y="512" fill="#fb7185" fontSize="15" fontWeight="bold" textAnchor="middle">ZONA PESO LIBRE</text>

              <rect x="540" y="430" width="435" height="155" fill="#0f172a" stroke="#34d399" strokeWidth="1.5" rx="8" />
              <text x="757" y="512" fill="#34d399" fontSize="15" fontWeight="bold" textAnchor="middle">ZONA FUNCIONAL</text>
            </>
          )}

          {/* = 2. RENCA = */}
          {isRenca && (
            <>
              <rect x="25" y="270" width="950" height="35" fill="#0d1326" />
              <rect x="220" y="25" width="30" height="235" fill="#0d1326" />

              <rect x="25" y="45" width="180" height="210" fill="#0f172a" stroke="#334155" strokeWidth="1.5" rx="8" />
              <text x="115" y="130" fill="#94a3b8" fontSize="14" fontWeight="bold" textAnchor="middle">RECEPCIÓN</text>
              <rect x="45" y="145" width="140" height="50" fill="#131c38" stroke="#475569" strokeWidth="1" rx="6" />
              <text x="115" y="167" fill="#38bdf8" fontSize="10" fontWeight="bold" textAnchor="middle">📦 RETIRO TIENDA</text>

              <rect x="265" y="25" width="710" height="230" fill="#0f172a" stroke="#0ea5e9" strokeWidth="1.5" rx="8" />
              <text x="620" y="145" fill="#38bdf8" fontSize="17" fontWeight="bold" textAnchor="middle">ZONA CARDIO EXTENDIDA (RENCA)</text>

              <rect x="25" y="325" width="460" height="260" fill="#0f172a" stroke="#fbbf24" strokeWidth="1.5" rx="8" />
              <text x="255" y="460" fill="#fbbf24" fontSize="16" fontWeight="bold" textAnchor="middle">MUSCULACIÓN & PIERNAS</text>

              <rect x="515" y="325" width="460" height="260" fill="#0f172a" stroke="#34d399" strokeWidth="1.5" rx="8" />
              <text x="745" y="460" fill="#34d399" fontSize="16" fontWeight="bold" textAnchor="middle">PESO LIBRE & FUNCIONAL</text>
            </>
          )}

          {/* = 3. BATUCO (Corregido: Recepción formal + Cardio en Planta Baja + Escalera) = */}
          {isBatuco && (
            <>
              {/* Pasillos específicos para Batuco */}
              <rect x="25" y="220" width="950" height="30" fill="#0d1326" />
              <rect x="480" y="255" width="40" height="335" fill="#0d1326" />

              {/* Escalera Batuco */}
              <g transform="translate(485, 220)">
                <rect width="30" height="40" fill="#111827" stroke="#334155" strokeWidth="1" rx="2" />
                <line x1="3" y1="10" x2="27" y2="10" stroke="#fbbf24" strokeWidth="1.5" />
                <line x1="3" y1="18" x2="27" y2="18" stroke="#fbbf24" strokeWidth="1.5" />
                <line x1="3" y1="26" x2="27" y2="26" stroke="#fbbf24" strokeWidth="1.5" />
                <text x="15" y="37" fill="#fbbf24" fontSize="6" fontWeight="bold" textAnchor="middle">▲ PISO 2</text>
              </g>

              {/* Zona Cardio Planta Baja */}
              <rect x="25" y="25" width="950" height="180" fill="#0f172a" stroke="#0ea5e9" strokeWidth="1.5" rx="8" />
              <text x="500" y="120" fill="#38bdf8" fontSize="18" fontWeight="bold" textAnchor="middle">ZONA CARDIO (PLANTA BAJA)</text>

              {/* Musculación & Recepción / Punto de Retiro */}
              <rect x="25" y="265" width="435" height="325" fill="#0f172a" stroke="#fbbf24" strokeWidth="1.5" rx="8" />
              <text x="242" y="340" fill="#fbbf24" fontSize="16" fontWeight="bold" textAnchor="middle">MUSCULACIÓN & PESO LIBRE</text>
              
              {/* Bloque Recepción y Punto de Retiro dentro de Musculación */}
              <rect x="75" y="375" width="335" height="175" fill="#131c38" stroke="#475569" strokeWidth="1.2" rx="6" />
              <text x="242" y="420" fill="#94a3b8" fontSize="14" fontWeight="bold" textAnchor="middle">RECEPCIÓN & ACCESO</text>
              <rect x="110" y="445" width="265" height="75" fill="#0b1124" stroke="#38bdf8" strokeWidth="1" rx="6" />
              <text x="242" y="475" fill="#38bdf8" fontSize="12" fontWeight="bold" textAnchor="middle">📦 PUNTO DE RETIRO</text>
              <text x="242" y="495" fill="#64748b" fontSize="10" textAnchor="middle">Atención a Clientes / Tienda</text>

              {/* Piernas & Funcional */}
              <rect x="540" y="265" width="435" height="325" fill="#0f172a" stroke="#34d399" strokeWidth="1.5" rx="8" />
              <text x="757" y="435" fill="#34d399" fontSize="17" fontWeight="bold" textAnchor="middle">PIERNAS & FUNCIONAL</text>
            </>
          )}

          {/* = 4. LAS CONDES = */}
          {isLasCondes && (
            <>
              <rect x="220" y="25" width="30" height="565" fill="#0d1326" />
              <rect x="25" y="300" width="950" height="30" fill="#0d1326" />

              <rect x="25" y="45" width="180" height="240" fill="#0f172a" stroke="#a855f7" strokeWidth="1.5" rx="8" />
              <text x="115" y="130" fill="#c084fc" fontSize="14" fontWeight="bold" textAnchor="middle">RECEPCIÓN VIP</text>
              <rect x="45" y="150" width="140" height="60" fill="#131c38" stroke="#475569" strokeWidth="1" rx="6" />
              <text x="115" y="175" fill="#38bdf8" fontSize="10" fontWeight="bold" textAnchor="middle">📦 RETIRO EXPRESS</text>

              <rect x="265" y="25" width="710" height="260" fill="#0f172a" stroke="#0ea5e9" strokeWidth="1.5" rx="8" />
              <text x="620" y="155" fill="#38bdf8" fontSize="18" fontWeight="bold" textAnchor="middle">CARDIO PANORÁMICO LAS CONDES</text>

              <rect x="25" y="350" width="440" height="235" fill="#0f172a" stroke="#fbbf24" strokeWidth="1.5" rx="8" />
              <text x="245" y="475" fill="#fbbf24" fontSize="16" fontWeight="bold" textAnchor="middle">MUSCULACIÓN EXCLUSIVE</text>

              <rect x="515" y="350" width="460" height="235" fill="#0f172a" stroke="#34d399" strokeWidth="1.5" rx="8" />
              <text x="745" y="475" fill="#34d399" fontSize="16" fontWeight="bold" textAnchor="middle">PESO LIBRE & FUNCIONAL</text>
            </>
          )}

          {/* Entrada y Salida Flotantes */}
          <g transform="translate(25, 2)">
            <rect width="90" height="26" fill="#065f46" stroke="#10b981" strokeWidth="1.5" rx="5" />
            <text x="45" y="17" fill="#34d399" fontSize="10" fontWeight="bold" textAnchor="middle">▶ ENTRADA</text>
          </g>

          <g transform="translate(130, 2)">
            <rect width="90" height="26" fill="#7f1d1d" stroke="#ef4444" strokeWidth="1.5" rx="5" />
            <text x="45" y="17" fill="#f87171" fontSize="10" fontWeight="bold" textAnchor="middle">SALIDA ◀</text>
          </g>
        </>
      ) : (
        /* =========================================================
            SEGUNDO PISO (PISO 2)
            ========================================================= */
        <>
          <rect x="25" y="270" width="950" height="40" fill="#0d1326" />
          <rect x="480" y="25" width="40" height="570" fill="#0d1326" />

          <g transform="translate(485, 275)">
            <rect width="30" height="50" fill="#111827" stroke="#334155" strokeWidth="1" rx="3" />
            <line x1="3" y1="12" x2="27" y2="12" stroke="#fbbf24" strokeWidth="1.5" />
            <line x1="3" y1="22" x2="27" y2="22" stroke="#fbbf24" strokeWidth="1.5" />
            <line x1="3" y1="32" x2="27" y2="32" stroke="#fbbf24" strokeWidth="1.5" />
            <text x="15" y="45" fill="#fbbf24" fontSize="6" fontWeight="bold" textAnchor="middle">▼ BAJADA</text>
          </g>

          <rect x="25" y="60" width="430" height="190" fill="#0f172a" stroke="#0ea5e9" strokeWidth="1.5" rx="8" />
          <text x="240" y="155" fill="#38bdf8" fontSize="16" fontWeight="bold" textAnchor="middle">
            {isLasCondes ? 'ESTUDIO PILATES & YOGA' : 'SALA DE SPINNING & CICLING'}
          </text>

          <rect x="540" y="25" width="435" height="225" fill="#0f172a" stroke="#f43f5e" strokeWidth="1.5" rx="8" />
          <text x="757" y="145" fill="#fb7185" fontSize="16" fontWeight="bold" textAnchor="middle">
            {isBatuco ? 'ZONA CROSSFIT SUPERIOR' : 'CALISTENIA & CORE'}
          </text>

          <rect x="25" y="330" width="430" height="255" fill="#0f172a" stroke="#fbbf24" strokeWidth="1.5" rx="8" />
          <text x="240" y="465" fill="#fbbf24" fontSize="16" fontWeight="bold" textAnchor="middle">
            {isRenca ? 'SALA EXCLUSIVE RENCA' : 'PESOS LIBRES SUPERIORES'}
          </text>

          <rect x="540" y="330" width="435" height="255" fill="#0f172a" stroke="#34d399" strokeWidth="1.5" rx="8" />
          <text x="757" y="465" fill="#34d399" fontSize="16" fontWeight="bold" textAnchor="middle">
            EVALUACIÓN & NUTRICIÓN
          </text>
        </>
      )}
    </svg>
  );
}