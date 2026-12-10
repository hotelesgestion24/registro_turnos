import { fechaHora } from '@/lib/cambios'

// Hoja de impresión: ocupa exactamente UNA página, del tamaño de papel y la orientación que se elijan.
// Solo se ve al imprimir o guardar como PDF (en pantalla no se muestra). El diseño completo está en
// app/globals.css (clases hoja-*): todo se mide con unidades de la página, por eso se adapta solo.
//
//  titulo, detalle  → encabezado
//  tarjetas         → [{ etiqueta, valor, nota?, tono?: 'ok' | 'alerta' }], todas en una línea
//  filas, columnas, reserva → solo para el Resumen: cantidad de filas y columnas de la matriz y alto fijo
//                    (en unidades) de lo que no es matriz; con eso la letra se ajusta para que todo entre
//  pie              → elemento opcional al final de la hoja (por ejemplo la fecha y hora de impresión)
export default function HojaImpresion({ titulo, detalle, tarjetas = [], filas, columnas, reserva, pie = null, children }) {
  const estilo = {}
  if (filas) estilo['--filas'] = filas
  if (columnas) estilo['--cols'] = columnas
  if (reserva) estilo['--reserva'] = reserva
  const tono = { ok: 'ok', alerta: 'alerta' }
  return (
    <section aria-label={titulo} className="hoja solo-impresion" style={estilo}>
      <header className="hoja-enc">
        <div>
          <p className="hoja-sup">Turnos · Reporte</p>
          <h1>{titulo}</h1>
          {detalle ? <p className="hoja-det">{detalle}</p> : null}
        </div>
        <p className="hoja-emi">Emitido: {fechaHora(new Date().toISOString())}</p>
      </header>

      {tarjetas.length ? (
        <div className="hoja-tarjetas" style={{ gridTemplateColumns: `repeat(${tarjetas.length}, minmax(0, 1fr))` }}>
          {tarjetas.map((t) => (
            <div key={t.etiqueta} className={`hoja-tarjeta ${tono[t.tono] || ''}`}>
              <p className="et">{t.etiqueta}</p>
              <p className="va">{t.valor}</p>
              {t.nota ? <p className="no">{t.nota}</p> : null}
            </div>
          ))}
        </div>
      ) : null}

      <div className="hoja-cuerpo">{children}</div>
      {pie}
    </section>
  )
}
