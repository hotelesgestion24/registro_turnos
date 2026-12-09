import { createClient } from '@/lib/supabase/server'
import { requirePerfil } from '@/lib/auth'
import { traerTodo } from '@/lib/consultas'
import { FUNCIONES, calcularHoras, fmtHoras, funcionTexto, totalHoras, valorFuncion } from '@/lib/estructura'
import { PALETA, contraste, parseMes } from '@/lib/turnos'
import FormAction, { Enviar } from '@/components/FormAction'
import UsuarioCampos from '../usuarios/UsuarioCampos'
import { crearUsuario } from '../usuarios/actions'
import { guardarEstructura } from './actions'
import BotonImprimir from '@/components/BotonImprimir'
import { EncabezadoReporte, TarjetasReporte } from '@/components/reporte/Reporte'

export const metadata = { title: 'Estructura' }

export default async function Estructura({ searchParams }) {
  await requirePerfil()
  const supabase = createClient()
  const mes = parseMes(searchParams?.mes)
  const hotelSel = Number(searchParams?.hotel) || 0
  const grupoSel = ['Conserje', 'Mucama'].includes(searchParams?.grupo) ? searchParams.grupo : ''
  const estadoSel = ['activos', 'inactivos'].includes(searchParams?.estado) ? searchParams.estado : ''

  const [{ data: hoteles }, { data: perfiles }, { data: codigos }, asignaciones, turnos] = await Promise.all([
    supabase.from('hoteles').select('*').order('id'),
    supabase.from('perfiles').select('*').or('rol.eq.empleado,grupo.not.is.null').order('legajo', { ascending: true, nullsFirst: false }),
    supabase.from('codigos_turno').select('hotel_id,codigo,horas'),
    supabase.from('empleado_hoteles').select('empleado_id,hotel_id'),
    traerTodo(() =>
      supabase.from('v_turnos').select('hotel_id,empleado_id,fecha,codigo').gte('fecha', mes.desde).lte('fecha', mes.hasta)
        .order('empleado_id').order('fecha').order('hotel_id')
    ),
  ])

  const lista = hoteles || []
  const conHoteles = !asignaciones.error
  const hotelesDe = {}
  ;(asignaciones.data || []).forEach((a) => {
    ;(hotelesDe[a.empleado_id] ||= new Set()).add(a.hotel_id)
  })
  const { horas, dias } = calcularHoras(turnos, codigos)

  const trabajaEn = (p, h) => (hotelesDe[p.id]?.has(h) ?? false) || (horas[p.id]?.[h] || 0) > 0
  const filas = (perfiles || []).filter((p) => {
    if (estadoSel === 'activos' && !p.activo) return false
    if (estadoSel === 'inactivos' && p.activo) return false
    if (grupoSel === 'Conserje' && !(p.grupo === 'Conserje' || p.tambien_conserje)) return false
    if (grupoSel === 'Mucama' && p.grupo !== 'Mucama') return false
    if (hotelSel && conHoteles && !trabajaEn(p, hotelSel)) return false
    return true
  })

  const totalPorHotel = Object.fromEntries(lista.map((h) => [h.id, filas.reduce((s, p) => s + (horas[p.id]?.[h.id] || 0), 0)]))
  const totalGeneral = filas.reduce((s, p) => s + totalHoras(horas[p.id]), 0)
  const sugerido = PALETA[(perfiles?.length || 0) % PALETA.length]

  // ---- Reporte imprimible: una hoja por hotel ----
  const hotelesVista = hotelSel ? lista.filter((h) => h.id === hotelSel) : lista
  const filtrosTexto = [
    `Grupo: ${grupoSel === 'Conserje' ? 'conserjes' : grupoSel === 'Mucama' ? 'housekeeping' : 'todos'}`,
    `Estado: ${estadoSel === 'activos' ? 'activos' : estadoSel === 'inactivos' ? 'inactivos' : 'todos'}`,
  ].join(' · ')
  const hotelesTexto = (p) => {
    const ids = lista.filter((h) => hotelesDe[p.id]?.has(h.id)).map((h) => h.nombre)
    return ids.length ? ids.join(' y ') : '–'
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h1 className="text-2xl font-bold">Estructura</h1>
        <div className="flex flex-wrap gap-2">
          <BotonImprimir />
          <a href={`/admin/exportar?mes=${mes.clave}`} className="btn-sec">Descargar Excel del mes</a>
        </div>
      </div>

      {!conHoteles ? (
        <p className="panel border-alerta p-4 text-sm print:hidden">
          Falta ejecutar el <strong>parche 03</strong> en Supabase (SQL Editor) para poder asignar hoteles. Mientras tanto
          se ven las horas, pero no se pueden elegir hoteles.
        </p>
      ) : null}

      <form method="get" className="flex flex-wrap items-end gap-3 print:hidden">
        <div>
          <label htmlFor="e-hotel" className="etiqueta">Hotel</label>
          <select id="e-hotel" name="hotel" defaultValue={hotelSel || ''} className="campo">
            <option value="">Todos</option>
            {lista.map((h) => <option key={h.id} value={h.id}>{h.nombre}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="e-grupo" className="etiqueta">Grupo</label>
          <select id="e-grupo" name="grupo" defaultValue={grupoSel} className="campo">
            <option value="">Todos</option>
            <option value="Conserje">Conserjes</option>
            <option value="Mucama">Housekeeping</option>
          </select>
        </div>
        <div>
          <label htmlFor="e-estado" className="etiqueta">Estado</label>
          <select id="e-estado" name="estado" defaultValue={estadoSel} className="campo">
            <option value="">Todos</option>
            <option value="activos">Activos</option>
            <option value="inactivos">Inactivos</option>
          </select>
        </div>
        <div>
          <label htmlFor="e-mes" className="etiqueta">Mes de las horas</label>
          <input id="e-mes" type="month" name="mes" defaultValue={mes.clave} className="campo" />
        </div>
        <button className="btn">Ver</button>
        <a href="/admin/estructura" className="btn-sec">Limpiar filtros</a>
      </form>

      {filas.length ? (
        <FormAction action={guardarEstructura} className="print:hidden">
          <input type="hidden" name="ids" value={filas.map((p) => p.id).join(',')} />
          <input type="hidden" name="conHoteles" value={conHoteles ? '1' : '0'} />

          <div className="max-h-[68vh] overflow-auto rounded-lg border border-linea bg-white">
            <table className="w-full border-separate border-spacing-0 text-sm">
              <thead>
                <tr className="text-left">
                  <th className="sticky left-0 top-0 z-20 border-b border-r border-linea bg-white px-3 py-2">Empleado</th>
                  <th className="sticky top-0 z-10 border-b border-linea bg-white px-3 py-2">Función</th>
                  {conHoteles
                    ? lista.map((h) => (
                        <th key={`ch-${h.id}`} className="sticky top-0 z-10 border-b border-linea bg-white px-3 py-2 text-center" title={`Tildar si trabaja en ${h.nombre}`}>
                          {h.nombre}
                        </th>
                      ))
                    : null}
                  <th className="sticky top-0 z-10 border-b border-linea bg-white px-3 py-2 text-center">Activo</th>
                  {lista.map((h) => (
                    <th key={h.id} className="sticky top-0 z-10 border-b border-linea bg-white px-3 py-2 text-right">Hs {h.nombre}</th>
                  ))}
                  <th className="sticky top-0 z-10 border-b border-linea bg-white px-3 py-2 text-right">Total hs</th>
                  <th className="sticky top-0 z-10 border-b border-linea bg-white px-3 py-2 text-right">Días</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((p) => (
                  <tr key={p.id} className={p.activo ? '' : 'bg-papel text-suave'}>
                    <th className={`sticky left-0 z-10 border-b border-r border-linea px-3 py-2 text-left font-medium ${p.activo ? 'bg-white' : 'bg-papel'}`}>
                      <span
                        style={{ background: p.color, color: contraste(p.color) }}
                        className="mr-2 inline-flex min-w-[1.75rem] justify-center rounded-full px-2 py-0.5 text-xs font-semibold"
                      >
                        {p.legajo || '–'}
                      </span>
                      {p.apellido_nombre}
                      {p.alias ? <span className="ml-1 text-xs font-normal text-suave">({p.alias})</span> : null}
                      <a href={`/cronograma?empleado=${p.id}&mes=${mes.clave}`} className="ml-2 text-xs font-semibold text-acento underline">Cronograma</a>
                    </th>
                    <td className="border-b border-linea px-3 py-2">
                      <select
                        name={`funcion_${p.id}`}
                        defaultValue={valorFuncion(p)}
                        aria-label={`${p.apellido_nombre}: función`}
                        className="campo min-w-[11rem] py-1.5"
                      >
                        {!p.grupo ? <option value="">Sin función</option> : null}
                        {FUNCIONES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                      </select>
                    </td>
                    {conHoteles
                      ? lista.map((h) => (
                          <td key={`c-${p.id}-${h.id}`} className="border-b border-linea px-3 py-2 text-center">
                            <input
                              type="checkbox"
                              name={`hotel_${p.id}_${h.id}`}
                              defaultChecked={hotelesDe[p.id]?.has(h.id) ?? false}
                              aria-label={`${p.apellido_nombre}: ${h.nombre}`}
                              className="h-5 w-5"
                            />
                          </td>
                        ))
                      : null}
                    <td className="border-b border-linea px-3 py-2 text-center">
                      <input
                        type="checkbox"
                        name={`activo_${p.id}`}
                        defaultChecked={p.activo}
                        aria-label={`${p.apellido_nombre}: activo`}
                        className="h-5 w-5"
                      />
                    </td>
                    {lista.map((h) => (
                      <td key={h.id} className="border-b border-linea px-3 py-2 text-right tabular-nums">
                        {fmtHoras(horas[p.id]?.[h.id])}
                      </td>
                    ))}
                    <td className="border-b border-linea px-3 py-2 text-right font-semibold tabular-nums">{fmtHoras(totalHoras(horas[p.id]))}</td>
                    <td className="border-b border-linea px-3 py-2 text-right tabular-nums">{dias[p.id] || 0}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold">
                  <th className="sticky bottom-0 left-0 z-20 border-r border-t border-linea bg-white px-3 py-2 text-left">Total ({filas.length})</th>
                  <td className="sticky bottom-0 z-10 border-t border-linea bg-white" />
                  {conHoteles ? lista.map((h) => <td key={`pf-${h.id}`} className="sticky bottom-0 z-10 border-t border-linea bg-white" />) : null}
                  <td className="sticky bottom-0 z-10 border-t border-linea bg-white" />
                  {lista.map((h) => (
                    <td key={h.id} className="sticky bottom-0 z-10 border-t border-linea bg-white px-3 py-2 text-right tabular-nums">{fmtHoras(totalPorHotel[h.id])}</td>
                  ))}
                  <td className="sticky bottom-0 z-10 border-t border-linea bg-white px-3 py-2 text-right tabular-nums">{fmtHoras(totalGeneral)}</td>
                  <td className="sticky bottom-0 z-10 border-t border-linea bg-white" />
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Enviar>Guardar función, hoteles y estado</Enviar>
            <p className="text-sm text-suave">
              Las horas son las del mes de {mes.titulo} e incluyen los cambios aceptados. Quien está inactivo no puede ingresar
              y no aparece en la carga de turnos. Quien no tiene ningún hotel tampoco aparece en la carga.
            </p>
          </div>
        </FormAction>
      ) : (
        <p className="panel p-4 text-sm">No hay empleados con esos filtros.</p>
      )}

      {/* Solo se ve al imprimir: una hoja por hotel, con sus propias tarjetas */}
      <div className="hidden print:block">
        {hotelesVista.map((h, i) => {
          const gente = filas.filter((p) => trabajaEn(p, h.id))
          const activas = gente.filter((p) => p.activo).length
          const horasHotel = gente.reduce((t, p) => t + (horas[p.id]?.[h.id] || 0), 0)
          const horasTodas = gente.reduce((t, p) => t + totalHoras(horas[p.id]), 0)
          const diasHotel = gente.reduce((t, p) => t + (dias[p.id] || 0), 0)
          const conserjes = gente.filter((p) => p.grupo === 'Conserje' || p.tambien_conserje).length
          const housekeeping = gente.filter((p) => p.grupo === 'Mucama').length
          return (
            <section key={h.id} aria-label={h.nombre} className={`space-y-3 ${i ? 'break-before-page' : ''}`}>
              <EncabezadoReporte titulo={`${h.nombre} · Estructura de personal · horas de ${mes.titulo}`} detalle={filtrosTexto} />
              <TarjetasReporte
                items={[
                  { etiqueta: 'Personas', valor: gente.length, nota: `${activas} activas · ${gente.length - activas} inactivas` },
                  { etiqueta: `Horas en ${h.nombre}`, valor: fmtHoras(horasHotel), nota: 'del mes' },
                  { etiqueta: 'Conserjes', valor: conserjes, nota: 'incluye housekeeping que cubre' },
                  { etiqueta: 'Housekeeping', valor: housekeeping },
                ]}
              />
              {gente.length ? (
                <table className="w-full border-collapse text-[10px]">
                  <thead>
                    <tr className="bg-papel text-left">
                      <th className="border border-linea px-2 py-1">Empleado</th>
                      <th className="border border-linea px-2 py-1">Función</th>
                      <th className="border border-linea px-2 py-1">Hoteles</th>
                      <th className="border border-linea px-2 py-1 text-center">Estado</th>
                      <th className="border border-linea px-2 py-1 text-right">Hs {h.nombre}</th>
                      <th className="border border-linea px-2 py-1 text-right">Total hs</th>
                      <th className="border border-linea px-2 py-1 text-right">Días</th>
                    </tr>
                  </thead>
                  <tbody>
                    {gente.map((p) => (
                      <tr key={p.id} className={p.activo ? '' : 'text-suave'}>
                        <td className="border border-linea px-2 py-1">
                          <span style={{ background: p.color, color: contraste(p.color) }} className="mr-1.5 inline-flex min-w-[1.4rem] justify-center rounded-full px-1.5 text-[9px] font-semibold">{p.legajo || '–'}</span>
                          {p.apellido_nombre}
                        </td>
                        <td className="border border-linea px-2 py-1">{funcionTexto(p)}</td>
                        <td className="border border-linea px-2 py-1">{hotelesTexto(p)}</td>
                        <td className="border border-linea px-2 py-1 text-center">{p.activo ? 'Activo' : 'Inactivo'}</td>
                        <td className="border border-linea px-2 py-1 text-right tabular-nums">{fmtHoras(horas[p.id]?.[h.id])}</td>
                        <td className="border border-linea px-2 py-1 text-right font-bold tabular-nums">{fmtHoras(totalHoras(horas[p.id]))}</td>
                        <td className="border border-linea px-2 py-1 text-right tabular-nums">{dias[p.id] || 0}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-papel font-bold">
                      <td className="border border-linea px-2 py-1" colSpan={4}>Total ({gente.length})</td>
                      <td className="border border-linea px-2 py-1 text-right tabular-nums">{fmtHoras(horasHotel)}</td>
                      <td className="border border-linea px-2 py-1 text-right tabular-nums">{fmtHoras(horasTodas)}</td>
                      <td className="border border-linea px-2 py-1 text-right tabular-nums">{diasHotel}</td>
                    </tr>
                  </tfoot>
                </table>
              ) : (
                <p className="text-xs text-suave">No hay personas de este hotel con esos filtros.</p>
              )}
              <p className="text-[9px] text-suave">«Total hs» y «Días» suman todos los hoteles donde trabaja la persona en el mes.</p>
            </section>
          )
        })}
      </div>

      <details className="panel p-4 print:hidden">
        <summary className="cursor-pointer font-semibold">Agregar empleado</summary>
        <FormAction action={crearUsuario} limpiar className="mt-4 grid gap-4 sm:grid-cols-2">
          <UsuarioCampos color={sugerido} prefijo="nuevo" hoteles={lista} />
          <div>
            <label htmlFor="nuevo-pass" className="etiqueta">Contraseña inicial</label>
            <input id="nuevo-pass" name="password" type="password" minLength={4} required autoComplete="new-password" className="campo" />
          </div>
          <div className="sm:col-span-2">
            <Enviar>Crear usuario</Enviar>
          </div>
        </FormAction>
      </details>
    </div>
  )
}
