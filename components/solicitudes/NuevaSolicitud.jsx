'use client'
import { useState } from 'react'
import FormAction, { Enviar } from '@/components/FormAction'
import { CLASES, MOTIVOS } from '@/lib/cambios'
import { fechaCorta } from '@/lib/turnos'
import { crearSolicitudNueva } from '@/lib/solicitudes-actions'

// Contenedor: al enviar con éxito se vacía el formulario y se muestra el resultado
export default function NuevaSolicitud(props) {
  const [clave, setClave] = useState(0)
  const [resultado, setResultado] = useState('')
  return (
    <div>
      {resultado ? <p role="status" className="mb-3 text-sm font-medium text-ok">{resultado}</p> : null}
      <Formulario
        key={clave}
        {...props}
        alExito={(estado) => {
          setResultado(estado.mensaje)
          setClave((k) => k + 1)
        }}
      />
    </div>
  )
}

function Formulario({ esAdmin, yo, personas, hoteles, codigos, proximos, alExito }) {
  const [clase, setClase] = useState('solicitud')
  const [motivo, setMotivo] = useState('')
  const [dest, setDest] = useState([''])
  const [hotel, setHotel] = useState(String(hoteles[0]?.id ?? ''))
  const [resp, setResp] = useState(esAdmin ? '' : yo.id)
  const [fo, setFo] = useState('')
  const [co, setCo] = useState('')

  const motivos = Object.entries(MOTIVOS).filter(([, m]) => m.clase === clase && (esAdmin || m.origen === 'empleado'))
  const m = MOTIVOS[motivo]
  // Personas del hotel elegido (ya vienen ordenadas por ID): administración + conserjes y housekeeping asignados
  const hotelN = Number(hotel)
  const empleados = personas.filter((p) => p.grupo && p.hoteles.includes(hotelN))
  const usuarios = personas.filter((p) => p.rol === 'admin' || p.hoteles.includes(hotelN))
  const grupoResp = personas.find((e) => e.id === resp)?.grupo || (esAdmin ? null : yo.grupo)
  const codigosHotel = codigos.filter(
    (c) => c.hotel_id === Number(hotel) && (!grupoResp || c.grupo === 'Ambos' || c.grupo === grupoResp)
  )
  const reemplazantes = empleados.filter((e) => e.id !== resp && (!grupoResp || e.grupo === grupoResp))
  const nombreCodigo = Object.fromEntries(codigos.map((c) => [`${c.hotel_id}|${c.codigo}`, c.descripcion]))
  const nombreHotel = Object.fromEntries(hoteles.map((h) => [h.id, h.nombre]))
  const etiqueta = (u) => `${u.legajo ? `${u.legajo} · ` : ''}${u.apellido_nombre}${u.rol === 'admin' ? ' (administración)' : ''}`

  function cambiarHotel(v) {
    const n = Number(v)
    setHotel(v)
    setCo('')
    // Si lo elegido no pertenece al hotel nuevo, se limpia
    setDest(dest.map((x) => (personas.some((p) => p.id === x && (p.rol === 'admin' || p.hoteles.includes(n))) ? x : '')))
    if (esAdmin && !personas.some((p) => p.id === resp && p.grupo && p.hoteles.includes(n))) setResp('')
  }

  function elegirProximo(v) {
    if (!v) return
    const [h, f, c] = v.split('|')
    setHotel(h)
    setFo(f)
    setCo(c)
  }

  return (
    <FormAction action={crearSolicitudNueva} alExito={alExito} className="panel space-y-5 p-4">
      <input type="hidden" name="clase" value={clase} />

      {/* Fila 1: Tipo y Destinatario(s) */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="s-tipo" className="etiqueta">Tipo</label>
          <select
            id="s-tipo"
            value={clase}
            onChange={(e) => {
              setClase(e.target.value)
              setMotivo('')
            }}
            className="campo"
          >
            {Object.entries(CLASES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="s-dest-0" className="etiqueta">Destinatario</label>
          <div className="space-y-2">
            {dest.map((d, i) => (
              <div key={i} className="flex gap-2">
                <select
                  id={`s-dest-${i}`}
                  name="destinatario"
                  required={i === 0}
                  value={d}
                  onChange={(e) => setDest(dest.map((x, j) => (j === i ? e.target.value : x)))}
                  className="campo"
                >
                  <option value="">Elegí un usuario</option>
                  {usuarios.filter((u) => u.id !== yo.id || esAdmin).map((u) => (
                    <option key={u.id} value={u.id}>{etiqueta(u)}</option>
                  ))}
                </select>
                {i === 0 ? (
                  <button
                    type="button"
                    onClick={() => setDest([...dest, ''])}
                    className="btn-sec px-4 text-lg"
                    aria-label="Agregar otro destinatario"
                    title="Agregar otro destinatario"
                  >
                    +
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDest(dest.filter((_, j) => j !== i))}
                    className="btn-sec px-4 text-lg"
                    aria-label="Quitar este destinatario"
                    title="Quitar este destinatario"
                  >
                    −
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Fila 2: Hotel y Motivo */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="s-hotel" className="etiqueta">Hotel</label>
          <select id="s-hotel" name="hotel_id" required value={hotel} onChange={(e) => cambiarHotel(e.target.value)} className="campo">
            {hoteles.map((h) => <option key={h.id} value={h.id}>{h.nombre}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="s-motivo" className="etiqueta">Motivo</label>
          <select id="s-motivo" name="motivo_tipo" required value={motivo} onChange={(e) => setMotivo(e.target.value)} className="campo">
            <option value="" disabled>Elegí un motivo</option>
            {motivos.map(([v, mm]) => <option key={v} value={v}>{mm.texto}</option>)}
          </select>
        </div>
      </div>

      {/* Fila 3: Remitente y Comentarios */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="s-rem" className="etiqueta">Remitente</label>
          {esAdmin ? (
            <select id="s-rem" key={hotel} name="remitente" defaultValue={yo.id} className="campo">
              {usuarios.map((u) => <option key={u.id} value={u.id}>{etiqueta(u)}</option>)}
            </select>
          ) : (
            <input id="s-rem" value={yo.nombre} readOnly className="campo bg-papel" />
          )}
        </div>
        <div>
          <label htmlFor="s-com" className="etiqueta">Comentarios</label>
          <textarea id="s-com" name="comentarios" rows={2} maxLength={500} placeholder="Escribí un mensaje (opcional)" className="campo" />
        </div>
      </div>

      {/* Datos de la modificación */}
      <div>
        <h3 className="mb-3 border-t border-linea pt-4 text-lg font-bold">Datos de la modificación</h3>

        {!esAdmin && proximos.length ? (
          <div className="mb-4">
            <label htmlFor="s-prox" className="etiqueta">Completar con uno de mis próximos turnos (opcional)</label>
            <select id="s-prox" defaultValue="" onChange={(e) => elegirProximo(e.target.value)} className="campo">
              <option value="">Elegí un turno</option>
              {proximos.map((t) => (
                <option key={`${t.hotel_id}|${t.fecha}`} value={`${t.hotel_id}|${t.fecha}|${t.codigo}`}>
                  {fechaCorta(t.fecha)} · {t.codigo} {nombreCodigo[`${t.hotel_id}|${t.codigo}`] || ''} · {nombreHotel[t.hotel_id]}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="s-resp" className="etiqueta">Responsable del turno original</label>
            {esAdmin ? (
              <select id="s-resp" name="responsable" required value={resp} onChange={(e) => { setResp(e.target.value); setCo('') }} className="campo">
                <option value="" disabled>Elegí una persona</option>
                {empleados.map((e) => <option key={e.id} value={e.id}>{e.legajo ? `${e.legajo} · ` : ''}{e.apellido_nombre}</option>)}
              </select>
            ) : (
              <input id="s-resp" value={yo.nombre} readOnly className="campo bg-papel" />
            )}
          </div>
          <div>
            <label htmlFor="s-fo" className="etiqueta">Fecha turno original</label>
            <input id="s-fo" name="fecha_origen" type="date" required value={fo} onChange={(e) => setFo(e.target.value)} className="campo" />
          </div>
          <div>
            <label htmlFor="s-co" className="etiqueta">Código de turno original</label>
            <select id="s-co" name="codigo_origen" required value={co} onChange={(e) => setCo(e.target.value)} className="campo">
              <option value="" disabled>Elegí un código</option>
              {codigosHotel.map((c) => <option key={c.codigo} value={c.codigo}>{c.codigo} · {c.descripcion}</option>)}
            </select>
          </div>

          <div>
            <label htmlFor="s-rem2" className="etiqueta">Reemplazante a permutar{m?.reemplazante ? '' : ' (opcional)'}</label>
            <select id="s-rem2" key={`${hotel}-${resp}`} name="reemplazante" required={!!m?.reemplazante} defaultValue="" className="campo">
              <option value="">{m?.reemplazante ? 'Elegí una persona' : 'Sin reemplazante'}</option>
              {reemplazantes.map((e) => <option key={e.id} value={e.id}>{e.legajo ? `${e.legajo} · ` : ''}{e.apellido_nombre}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="s-fn" className="etiqueta">Fecha turno nuevo{m?.nuevo ? '' : ' (opcional)'}</label>
            <input id="s-fn" name="fecha_cambiado" type="date" required={!!m?.nuevo} className="campo" />
          </div>
          <div>
            <label htmlFor="s-cn" className="etiqueta">Código de turno nuevo{m?.nuevo ? '' : ' (opcional)'}</label>
            <select id="s-cn" name="codigo_nuevo" required={!!m?.nuevo} defaultValue="" className="campo">
              <option value="">{m?.nuevo ? 'Elegí un código' : 'Sin definir'}</option>
              {codigosHotel.map((c) => <option key={c.codigo} value={c.codigo}>{c.codigo} · {c.descripcion}</option>)}
            </select>
          </div>
        </div>
        <p className="mt-3 text-sm text-suave">
          {clase === 'solicitud'
            ? 'Una solicitud se aplica en los turnos cuando todos los destinatarios la aceptan. Si alguno la rechaza, queda rechazada.'
            : 'Un aviso no necesita confirmación: queda “Notificado” cuando el destinatario lo ve. No modifica la programación de turnos.'}
        </p>
      </div>

      <Enviar>{clase === 'solicitud' ? 'Enviar solicitud' : 'Enviar aviso'}</Enviar>
    </FormAction>
  )
}
