import FormAction, { Enviar } from '@/components/FormAction'
import { CLASES, estadoSolicitud, fechaHora, motivoTexto } from '@/lib/cambios'
import { fechaCorta } from '@/lib/turnos'
import { responderSolicitud, retirarSolicitudNueva } from '@/lib/solicitudes-actions'
import { responderCambio, responderPropuesta, retirarSolicitud } from '@/app/(app)/cambios/actions'
import { resolverCambio } from '@/app/(app)/admin/cambios/actions'

const RESP = {
  aceptada: 'text-emerald-800',
  rechazada: 'text-rose-800',
  notificado: 'text-emerald-800',
}
const RESP_TXT = { aceptada: 'Aceptada', rechazada: 'Rechazada', notificado: 'Notificado' }

function Datos({ s }) {
  return (
    <dl className="space-y-0.5 text-xs">
      <div><dt className="inline text-suave">Hotel: </dt><dd className="inline">{s.hotel}</dd></div>
      <div><dt className="inline text-suave">Responsable: </dt><dd className="inline">{s.responsable}</dd></div>
      <div><dt className="inline text-suave">Original: </dt><dd className="inline">{s.turno_origen} · {fechaCorta(s.fecha_origen)}</dd></div>
      {s.reemplazante ? <div><dt className="inline text-suave">Reemplazante: </dt><dd className="inline">{s.reemplazante}</dd></div> : null}
      {s.fecha_cambiado ? (
        <div><dt className="inline text-suave">Nuevo: </dt><dd className="inline">{s.turno_cambiado ? `${s.turno_cambiado} · ` : ''}{fechaCorta(s.fecha_cambiado)}</dd></div>
      ) : null}
    </dl>
  )
}

// Columna "Respuesta": solo para solicitudes
function Respuesta({ s, dests, yo, esAdmin }) {
  if (s.clase === 'aviso') return <span className="text-suave">—</span>

  // Solicitudes anteriores a esta versión: mismos botones que antes
  if (s.modo !== 'destinatarios') {
    const pendiente = s.estado === 'solicitada'
    if (pendiente && s.modo === 'empresa' && s.solicitante_id === yo.id && s.solicitante_acepta === null) {
      return (
        <FormAction action={responderPropuesta} className="flex flex-wrap gap-2">
          <input type="hidden" name="id" value={s.id} />
          <Enviar name="respuesta" value="si" className="btn px-3 py-1.5 text-xs">Confirmar</Enviar>
          <Enviar name="respuesta" value="no" className="btn-peligro px-3 py-1.5 text-xs">Rechazar</Enviar>
        </FormAction>
      )
    }
    if (pendiente && s.modo === 'con_reemplazante' && s.reemplazante_id === yo.id && s.reemplazante_acepta === null) {
      return (
        <FormAction action={responderCambio} className="flex flex-wrap gap-2">
          <input type="hidden" name="id" value={s.id} />
          <Enviar name="respuesta" value="si" className="btn px-3 py-1.5 text-xs">Aceptar</Enviar>
          <Enviar name="respuesta" value="no" className="btn-peligro px-3 py-1.5 text-xs">Rechazar</Enviar>
        </FormAction>
      )
    }
    if (pendiente && esAdmin) {
      return (
        <FormAction action={resolverCambio} className="flex flex-wrap gap-2">
          <input type="hidden" name="id" value={s.id} />
          <Enviar name="estado" value="aceptada" className="btn px-3 py-1.5 text-xs">Aceptar</Enviar>
          <Enviar name="estado" value="rechazada" className="btn-peligro px-3 py-1.5 text-xs">Rechazar</Enviar>
        </FormAction>
      )
    }
    if (pendiente && s.solicitante_id === yo.id && s.modo !== 'empresa') {
      return (
        <FormAction action={retirarSolicitud}>
          <input type="hidden" name="id" value={s.id} />
          <Enviar className="btn-sec px-3 py-1.5 text-xs">Retirar</Enviar>
        </FormAction>
      )
    }
    return <span className="text-suave">—</span>
  }

  const mia = dests.find((d) => d.destinatario_id === yo.id)
  return (
    <div className="space-y-2">
      {dests.map((d) => (
        <p key={d.destinatario_id} className="text-xs">
          <span className="font-semibold">{d.destinatario}: </span>
          {d.respuesta ? (
            <span className={RESP[d.respuesta]}>{RESP_TXT[d.respuesta]}</span>
          ) : (
            <span className="text-suave">Pendiente</span>
          )}
          {d.observaciones ? <span className="block text-suave">«{d.observaciones}»</span> : null}
          {d.respondido_en && d.respuesta !== 'notificado' ? <span className="block text-suave">{fechaHora(d.respondido_en)}</span> : null}
        </p>
      ))}
      {mia && !mia.respuesta && s.estado === 'solicitada' ? (
        <FormAction action={responderSolicitud} className="space-y-2 rounded-md border border-linea bg-papel p-2">
          <input type="hidden" name="id" value={s.id} />
          <div>
            <label htmlFor={`st-${s.id}`} className="etiqueta text-xs">Status</label>
            <select id={`st-${s.id}`} name="respuesta" required defaultValue="" className="campo py-1.5 text-sm">
              <option value="" disabled>Elegí</option>
              <option value="aceptada">Aceptada</option>
              <option value="rechazada">Rechazada</option>
            </select>
          </div>
          <div>
            <label htmlFor={`ob-${s.id}`} className="etiqueta text-xs">Observaciones</label>
            <input id={`ob-${s.id}`} name="observaciones" maxLength={300} className="campo py-1.5 text-sm" />
          </div>
          <Enviar className="btn px-3 py-1.5 text-xs">Responder</Enviar>
        </FormAction>
      ) : null}
    </div>
  )
}

export default function ListadoSolicitudes({ solicitudes, destPorId, yo, esAdmin }) {
  if (!solicitudes.length) return <p className="text-sm text-suave">Todavía no hay solicitudes ni avisos.</p>

  return (
    <div className="overflow-auto rounded-lg border border-linea bg-white">
      <table className="w-full min-w-[60rem] border-separate border-spacing-0 text-sm">
        <thead>
          <tr className="text-left">
            {['Fecha y hora', 'Tipo', 'Motivo', 'Remitente', 'Destinatario', 'Datos de la modificación', 'Comentarios', 'Estado', 'Respuesta'].map((t) => (
              <th key={t} className="sticky top-0 z-10 border-b border-linea bg-white px-3 py-2">{t}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {solicitudes.map((s) => {
            const dests = destPorId[s.id] || []
            const e = estadoSolicitud(s, dests)
            const puedeRetirar =
              s.modo === 'destinatarios' && s.remitente_id === yo.id && s.estado === 'solicitada' && dests.every((d) => !d.leido_en && !d.respondido_en)
            return (
              <tr key={s.id} className="align-top">
                <td className="whitespace-nowrap border-b border-linea px-3 py-2 tabular-nums">{fechaHora(s.creado)}</td>
                <td className="border-b border-linea px-3 py-2">{CLASES[s.clase]}</td>
                <td className="border-b border-linea px-3 py-2">{motivoTexto(s)}</td>
                <td className="border-b border-linea px-3 py-2">{s.remitente}</td>
                <td className="border-b border-linea px-3 py-2">
                  {s.modo === 'destinatarios' ? dests.map((d) => d.destinatario).join(', ') || '—' : s.reemplazante || '—'}
                </td>
                <td className="border-b border-linea px-3 py-2"><Datos s={s} /></td>
                <td className="max-w-[16rem] border-b border-linea px-3 py-2 text-xs">{s.comentarios || '—'}</td>
                <td className="border-b border-linea px-3 py-2">
                  <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${e.clase}`}>{e.texto}</span>
                  {s.clase === 'aviso'
                    ? dests.filter((d) => d.leido_en).map((d) => (
                        <p key={d.destinatario_id} className="mt-1 text-xs text-suave">{d.destinatario}: {fechaHora(d.leido_en)}</p>
                      ))
                    : null}
                </td>
                <td className="min-w-[13rem] border-b border-linea px-3 py-2">
                  <Respuesta s={s} dests={dests} yo={yo} esAdmin={esAdmin} />
                  {puedeRetirar ? (
                    <FormAction action={retirarSolicitudNueva} className="mt-2">
                      <input type="hidden" name="id" value={s.id} />
                      <Enviar className="btn-sec px-3 py-1.5 text-xs">Retirar</Enviar>
                    </FormAction>
                  ) : null}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
