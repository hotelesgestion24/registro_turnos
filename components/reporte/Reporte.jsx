import { fechaHora } from '@/lib/cambios'

// Piezas del reporte imprimible. Solo se ven al imprimir o guardar como PDF (print:); en pantalla no se muestran.

export function EncabezadoReporte({ titulo, detalle }) {
  return (
    <header className="hidden border-b-2 border-tinta pb-2 print:block">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-suave">Turnos · Reporte</p>
          <h1 className="text-xl font-bold leading-tight">{titulo}</h1>
        </div>
        <p className="text-[10px] text-suave">Emitido: {fechaHora(new Date().toISOString())}</p>
      </div>
      {detalle ? <p className="mt-1 text-xs">{detalle}</p> : null}
    </header>
  )
}

// items: [{ etiqueta, valor, nota?, tono?: 'ok' | 'alerta' }]
export function TarjetasReporte({ items }) {
  const tono = { ok: 'border-ok', alerta: 'border-alerta' }
  return (
    // Todas las tarjetas van en una sola línea: una columna por tarjeta, del mismo ancho
    <section
      aria-label="Indicadores"
      className="hidden gap-1.5 print:grid"
      style={{ gridTemplateColumns: `repeat(${items.length || 1}, minmax(0, 1fr))` }}
    >
      {items.map((it) => (
        <div key={it.etiqueta} className={`min-w-0 break-inside-avoid rounded-lg border-2 bg-white px-2 py-1 ${tono[it.tono] || 'border-linea'}`}>
          <p className="text-[8px] font-semibold uppercase leading-tight tracking-wide text-suave">{it.etiqueta}</p>
          <p className="text-lg font-bold leading-tight tabular-nums">{it.valor}</p>
          {it.nota ? <p className="text-[8px] leading-tight text-suave">{it.nota}</p> : null}
        </div>
      ))}
    </section>
  )
}
