import { createClient } from '@/lib/supabase/server'
import FormAction, { Enviar } from '@/components/FormAction'
import TarjetaCambio from '@/components/TarjetaCambio'
import { ESTADOS, MODOS, TIPOS } from '@/lib/cambios'
import { fechaCorta, fechaLarga } from '@/lib/turnos'
import { resolverCambio, cargarCambio } from './actions'

export const metadata = { title: 'Cambios de turno' }

export default async function AdminCambios() {
  const supabase = createClient()
  const [{ data: cambios }, { data: empleados }, { data: codigos }, { data: hoteles }] = await Promise.all([
    supabase.from('v_cambios').select('*').order('creado', { ascending: false }).limit(150),
    supabase.from('perfiles').select('id,legajo,apellido_nombre,grupo').eq('rol', 'empleado').eq('activo', true).order('apellido_nombre'),
    supabase.from('codigos_turno').select('*').order('codigo'),
    supabase.from('hoteles').select('*').order('id'),
  ])

  const todas = cambios || []
  // Pedidos de empleados que tiene que resolver la administración
  const pendientes = todas.filter((c) => c.estado === 'solicitada' && c.modo !== 'empresa')
  // Propuestas de la empresa que esperan la confirmación del empleado
  const enEspera = todas.filter((c) => c.estado === 'solicitada' && c.modo === 'empresa')
  const etiqueta = (e) => `${e.legajo ? `${e.legajo} · ` : ''}${e.apellido_nombre}`

  return (
    <div className="space-y-10">
      <h1 className="text-2xl font-bold">Cambios de turno</h1>

      <section aria-labelledby="pend">
        <h2 id="pend" className="mb-3 text-xl font-bold">Para aceptar o rechazar ({pendientes.length})</h2>
        {pendientes.length ? (
          <ul className="space-y-3">
            {pendientes.map((c) => {
              const mismoGrupo = (empleados || []).filter((e) => e.grupo === c.grupo && e.id !== c.solicitante_id)
              const delHotel = (codigos || []).filter((x) => x.hotel_id === c.hotel_id && (x.grupo === 'Ambos' || x.grupo === c.grupo))
              return (
                <TarjetaCambio key={c.id} c={c} mostrarSolicitante>
                  <FormAction action={resolverCambio} className="mt-3 grid gap-3 sm:grid-cols-3">
                    <input type="hidden" name="id" value={c.id} />
                    {/* Botón por defecto (Enter): no hace nada, para no aceptar por accidente */}
                    <button type="submit" name="estado" value="" tabIndex={-1} aria-hidden="true" className="sr-only" />
                    <div>
                      <label htmlFor={`r${c.id}`} className="etiqueta">Reemplazante</label>
                      <select id={`r${c.id}`} name="reemplazante" defaultValue={c.reemplazante_id || ''} disabled={c.modo === 'con_reemplazante'} className="campo disabled:bg-papel">
                        <option value="">Sin definir</option>
                        {mismoGrupo.map((e) => <option key={e.id} value={e.id}>{etiqueta(e)}</option>)}
                      </select>
                    </div>
                    <div>
                      <label htmlFor={`f${c.id}`} className="etiqueta">Fecha del turno cambiado</label>
                      <input id={`f${c.id}`} name="fecha_cambiado" type="date" defaultValue={c.fecha_cambiado || ''} className="campo" />
                    </div>
                    <div>
                      <label htmlFor={`t${c.id}`} className="etiqueta">Turno cambiado</label>
                      <select id={`t${c.id}`} name="turno_cambiado" defaultValue={c.turno_cambiado || ''} className="campo">
                        <option value="">Sin definir</option>
                        {delHotel.map((x) => <option key={x.codigo} value={x.codigo}>{x.codigo} · {x.descripcion}</option>)}
                      </select>
                    </div>
                    <div className="flex flex-wrap gap-2 sm:col-span-3">
                      <Enviar name="estado" value="aceptada">Aceptar</Enviar>
                      <Enviar name="estado" value="rechazada" className="btn-peligro">Rechazar</Enviar>
                    </div>
                  </FormAction>
                </TarjetaCambio>
              )
            })}
          </ul>
        ) : (
          <p className="text-sm text-suave">No hay pedidos de empleados pendientes.</p>
        )}
      </section>

      {enEspera.length ? (
        <section aria-labelledby="espera">
          <h2 id="espera" className="mb-1 text-xl font-bold">Esperando la confirmación del empleado ({enEspera.length})</h2>
          <p className="mb-3 text-sm text-suave">Son propuestas de la empresa. Se aplican cuando el empleado las confirma.</p>
          <ul className="space-y-3">
            {enEspera.map((c) => (
              <TarjetaCambio key={c.id} c={c} mostrarSolicitante>
                <FormAction action={resolverCambio} className="mt-3">
                  <input type="hidden" name="id" value={c.id} />
                  <Enviar name="estado" value="rechazada" className="btn-peligro">Anular propuesta</Enviar>
                </FormAction>
              </TarjetaCambio>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="directo">
        <h2 id="directo" className="mb-3 text-xl font-bold">Solicitud de cambio</h2>
        <FormAction action={cargarCambio} limpiar className="panel grid gap-4 p-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="d-origen" className="etiqueta">¿Cómo se registra?</label>
            <select id="d-origen" name="origen" defaultValue="empresa" className="campo">
              <option value="empresa">La empresa lo propone: el empleado debe confirmarlo</option>
              <option value="directo">Ya está acordado con el empleado: se aplica enseguida</option>
            </select>
          </div>
          <div>
            <label htmlFor="d-hotel" className="etiqueta">Hotel</label>
            <select id="d-hotel" name="hotel_id" required className="campo">
              {(hoteles || []).map((h) => <option key={h.id} value={h.id}>{h.nombre}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="d-tipo" className="etiqueta">Tipo de cambio</label>
            <select id="d-tipo" name="tipo" required className="campo">
              {Object.entries(TIPOS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="d-sol" className="etiqueta">Empleado</label>
            <select id="d-sol" name="solicitante" required defaultValue="" className="campo">
              <option value="" disabled>Elegí una persona</option>
              {(empleados || []).map((e) => <option key={e.id} value={e.id}>{etiqueta(e)} ({e.grupo})</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="d-fo" className="etiqueta">Fecha del turno original</label>
            <input id="d-fo" name="fecha_origen" type="date" required className="campo" />
          </div>
          <div>
            <label htmlFor="d-rem" className="etiqueta">Reemplazante (obligatorio si se aplica enseguida)</label>
            <select id="d-rem" name="reemplazante" defaultValue="" className="campo">
              <option value="">Sin reemplazante</option>
              {(empleados || []).map((e) => <option key={e.id} value={e.id}>{etiqueta(e)} ({e.grupo})</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="d-fc" className="etiqueta">Fecha del turno nuevo</label>
            <input id="d-fc" name="fecha_cambiado" type="date" required className="campo" />
          </div>
          <div>
            <label htmlFor="d-tc" className="etiqueta">Turno nuevo (obligatorio si lo propone la empresa)</label>
            <select id="d-tc" name="turno_cambiado" defaultValue="" className="campo">
              <option value="">Sin definir</option>
              {(hoteles || []).map((h) => (
                <optgroup key={h.id} label={h.nombre}>
                  {(codigos || []).filter((x) => x.hotel_id === h.id).map((x) => (
                    <option key={`${h.id}${x.codigo}`} value={x.codigo}>{x.codigo} · {x.descripcion}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="d-mot" className="etiqueta">Motivo (opcional)</label>
            <input id="d-mot" name="motivo" maxLength={300} className="campo" />
          </div>
          <div className="sm:col-span-2">
            <p className="mb-3 text-sm text-suave">El turno original se toma de lo que el empleado tiene cargado ese día.</p>
            <Enviar>Registrar solicitud</Enviar>
          </div>
        </FormAction>
      </section>

      <section aria-labelledby="todas">
        <h2 id="todas" className="mb-3 text-xl font-bold">Todas las solicitudes ({todas.length})</h2>
        {todas.length ? (
          <ul className="panel divide-y divide-linea">
            {todas.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-3 text-sm">
                <span>
                  <span className="text-suave">{fechaLarga(c.fecha_registro)} · </span>
                  <span className="font-semibold">{c.solicitante}</span>
                  {' '}· {TIPOS[c.tipo]} · {c.hotel} · {c.turno_origen} del {fechaCorta(c.fecha_origen)}
                </span>
                <span className="flex items-center gap-2">
                  <span className="text-suave">{MODOS[c.modo]}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${ESTADOS[c.estado].clase}`}>{ESTADOS[c.estado].texto}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-suave">Todavía no hay solicitudes cargadas.</p>
        )}
      </section>
    </div>
  )
}
