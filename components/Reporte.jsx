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
    <section aria-label="Indicadores" className="hidden grid-cols-4 gap-2 print:grid">
      {items.map((it) => (
        <div key={it.etiqueta} className={`break-inside-avoid rounded-lg border-2 bg-white px-3 py-2 ${tono[it.tono] || 'border-linea'}`}>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-suave">{it.etiqueta}</p>
          <p className="text-2xl font-bold leading-tight tabular-nums">{it.valor}</p>
          {it.nota ? <p className="text-[10px] leading-tight text-suave">{it.nota}</p> : null}
        </div>
      ))}
    </section>
  )
}
