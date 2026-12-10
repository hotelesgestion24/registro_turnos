import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { requirePerfil } from '@/lib/auth'
import {
  categoriaCodigo, diaSemana, estiloCodigo, fechaCorta, fechaDia, hoy, mapaCodigos, parseMes, rangoTexto,
} from '@/lib/turnos'
import { ESTADOS_SOLICITUD, textoNovedad } from '@/lib/cambios'
import { fmtHoras } from '@/lib/estructura'
import CodigoChip from '@/components/CodigoChip'
import BotonImprimir from '@/components/BotonImprimir'
import HojaImpresion from '@/components/reporte/HojaImpresion'
import PieImpresion from '@/components/reporte/PieImpresion'

export const metadata = { title: 'Cronograma' }

const SEMANA = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom']

export default async function Cronograma({ searchParams }) {
  const perfil = await requirePerfil()
  const supabase = createClient()
  const esAdmin = perfil.rol === 'admin'
  const mes = parseMes(searchParams?.mes)
  const hoyStr = hoy()

  // El empleado ve su propio cronograma; la administración elige a quién mirar.
  let empleado = perfil
  let lista = []
  if (esAdmin) {
    const { data } = await supabase
      .from('perfiles')
      .select('id,legajo,alias,apellido_nombre,grupo,activo')
      .or('rol.eq.empleado,grupo.not.is.null')
      .order('legajo', { ascending: true, nullsFirst: false })
    lista = data || []
    empleado = lista.find((e) => e.id === searchParams?.empleado) || lista.find((e) => e.activo) || lista[0] || null
  }

  if (!empleado) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">Cronograma</h1>
        <p className="panel p-4 text-sm">Todavía no hay empleados cargados.</p>
      </div>
    )
  }

  const [{ data: turnos }, { data: codigos }, { data: hoteles }, sol] = await Promise.all([
    supabase.from('v_turnos').select('hotel_id,fecha,codigo,cambiado').eq('empleado_id', empleado.id).gte('fecha', mes.desde).lte('fecha', mes.hasta).order('fecha'),
    supabase.from('codigos_turno').select('*'),
    supabase.from('hoteles').select('*'),
    // Solicitudes y avisos donde participa esta persona (si falta el parche 06 se muestran igual los turnos)
    supabase
      .from('v_solicitudes')
      .select('*')
      .or(`solicitante_id.eq.${empleado.id},reemplazante_id.eq.${empleado.id},remitente_id.eq.${empleado.id}`)
      .order('creado', { ascending: false })
      .limit(300),
  ])

  const info = mapaCodigos(codigos)
  const infoDe = (t) => info[`${t.hotel_id}|${t.codigo}`]
  const hotel = Object.fromEntries((hoteles || []).map((h) => [h.id, h.nombre]))

  const porFecha = {}
  ;(turnos || []).forEach((t) => {
    ;(porFecha[t.fecha] ||= []).push(t)
  })

  // Novedades del mes: cambios aceptados o pendientes y avisos que tocan una fecha de este mes
  const enMes = (f) => !!f && f >= mes.desde && f <= mes.hasta
  const novedades = (sol.error ? [] : sol.data || []).filter((s) => s.estado !== 'rechazada' && (enMes(s.fecha_origen) || enMes(s.fecha_cambiado)))
  const marcas = {}
  novedades.forEach((s) => {
    const tipo = s.clase === 'aviso' ? 'aviso' : s.estado === 'aceptada' ? 'aplicado' : 'pendiente'
    ;[s.fecha_origen, s.fecha_cambiado].filter(enMes).forEach((f) => {
      const lista = (marcas[f] ||= [])
      if (!lista.some((m) => m.id === s.id)) lista.push({ id: s.id, tipo })
    })
  })

  // Indicadores del mes
  const total = { turnos: 0, horas: 0, francos: 0, licencias: 0, cambios: 0 }
  ;(turnos || []).forEach((t) => {
    if (!t.codigo) return
    const cat = categoriaCodigo(t.codigo, infoDe(t))
    if (cat === 'trabajo') {
      total.turnos += 1
      total.horas += Number(infoDe(t).horas) || 0
    } else if (cat === 'franco') total.francos += 1
    else if (cat === 'licencia') total.licencias += 1
    if (t.cambiado) total.cambios += 1
  })

  const primerDia = (diaSemana(mes.desde) + 6) % 7 // semana desde el lunes
  const celdas = [...Array(primerDia).fill(null), ...Array.from({ length: mes.dias }, (_, i) => i + 1)]
  const nombre = empleado.alias || empleado.apellido_nombre
  const base = esAdmin ? `/cronograma?empleado=${empleado.id}` : '/cronograma?'
  const enlaceMes = (m) => `${base}${esAdmin ? '&' : ''}mes=${m}`

  const tarjetas = [
    { etiqueta: 'Turnos asignados', valor: total.turnos, nota: `${fmtHoras(total.horas)} hs en el mes` },
    { etiqueta: 'Francos', valor: total.francos, nota: 'L y FC' },
    { etiqueta: 'Licencias y ausencias', valor: total.licencias, nota: 'vacaciones, enfermedad, ausencia' },
    { etiqueta: 'Novedades', valor: novedades.length, nota: `${total.cambios} ${total.cambios === 1 ? 'día modificado' : 'días modificados'} por cambios` },
  ]

  // ---- Hoja impresa: una sola página, del tamaño de papel que se elija ----
  const semanas = Math.ceil(celdas.length / 7)
  const MAX_NOV = 24
  const novImp = novedades.slice(0, MAX_NOV)
  const columnasNov = novImp.length > 12 ? 3 : novImp.length > 4 ? 2 : 1
  const detalleHoja = `${mes.titulo}${empleado.grupo ? ` · ${empleado.grupo === 'Mucama' ? 'Housekeeping' : 'Conserje'}` : ''}`
  const LEYENDA = [
    [{ horas: 8, desde: '07:00' }, 'M', 'mañana'],
    [{ horas: 8, desde: '15:00' }, 'T', 'tarde'],
    [{ horas: 8, desde: '23:00' }, 'N', 'noche'],
    [{ horas: 0 }, 'L', 'franco'],
    [{ horas: 0 }, 'V', 'vacaciones'],
    [{ horas: 0 }, 'E', 'enfermedad'],
    [{ horas: 0 }, 'A', 'ausencia'],
  ]

  const hoja = (
    <HojaImpresion titulo={`Cronograma · ${nombre}`} detalle={detalleHoja} tarjetas={tarjetas} pie={<PieImpresion />}>
      <div className="hoja-cal" style={{ '--semanas': semanas }}>
        <div className="cal-semana" aria-hidden="true">
          {SEMANA.map((d) => <div key={d}>{d}</div>)}
        </div>
        <div className="cal-grilla">
          {celdas.map((d, i) => {
            if (d === null) return <div key={`v${i}`} className="cal-celda cal-vacia" />
            const fecha = fechaDia(mes.clave, d)
            const filas = porFecha[fecha] || []
            const mar = marcas[fecha] || []
            return (
              <div key={fecha} className={`cal-celda${diaSemana(fecha) === 0 ? ' dom' : ''}`}>
                <div className="cal-top">
                  <span>{d}</span>
                  {mar.length ? (
                    <span className="cal-marcas">
                      {mar.map((m) => <i key={m.id} className={m.tipo === 'pendiente' ? 'pendiente' : m.tipo === 'aviso' ? 'aviso' : ''} />)}
                    </span>
                  ) : null}
                </div>
                {filas.map((t) => {
                  if (!t.codigo) return <p key={t.hotel_id} className="cal-lib">Turno liberado*</p>
                  const inf = infoDe(t)
                  const trabaja = categoriaCodigo(t.codigo, inf) === 'trabajo'
                  return (
                    <div key={t.hotel_id} className="cal-turno">
                      <span className={`hoja-cod${t.cambiado ? ' cambiado' : ''}`} style={estiloCodigo(inf, t.codigo)}>
                        {t.codigo}{t.cambiado ? '*' : ''}
                      </span>
                      <span className="cal-det">{trabaja ? `${rangoTexto(inf)} · ${hotel[t.hotel_id] || ''}` : inf?.descripcion}</span>
                    </div>
                  )
                })}
                {!filas.length ? <p className="cal-sin">Sin turno</p> : null}
              </div>
            )
          })}
        </div>
      </div>

      <ul className="hoja-leyenda" aria-label="Referencias">
        {LEYENDA.map(([inf, cod, texto]) => (
          <li key={cod}><span className="hoja-cod" style={estiloCodigo(inf, cod)}>{cod}</span>{texto}</li>
        ))}
        <li><b>*</b> modificado por un cambio aceptado</li>
        <li><i /> cambio aplicado</li>
        <li><i className="pendiente" /> solicitud pendiente</li>
        <li><i className="aviso" /> aviso</li>
      </ul>

      <section className="hoja-nov" aria-label="Novedades del mes">
        <h2>Novedades del mes</h2>
        {sol.error ? (
          <p className="hoja-nota">Para ver el detalle de solicitudes y avisos falta ejecutar el parche 06 en Supabase.</p>
        ) : novImp.length ? (
          <ul style={{ columnCount: columnasNov }}>
            {novImp.map((s) => {
              const est = s.clase === 'aviso' ? { texto: 'Aviso' } : ESTADOS_SOLICITUD[s.estado]
              return (
                <li key={s.id}>
                  <b>{est?.texto}</b>
                  {textoNovedad(s, empleado.id)}
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="hoja-nota">No hay cambios, avisos ni solicitudes en este mes.</p>
        )}
        {novedades.length > MAX_NOV ? <p className="hoja-nota">…y {novedades.length - MAX_NOV} más (se ven en pantalla).</p> : null}
      </section>
    </HojaImpresion>
  )

  return (
    <div className="space-y-6 print:!mt-0">

      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl font-bold">Cronograma</h1>
          <p className="text-sm text-suave">{esAdmin ? 'Turnos y novedades de cada persona, día por día.' : 'Tus turnos y novedades, día por día.'}</p>
        </div>
        <BotonImprimir />
      </div>

      {esAdmin ? (
        <form method="get" className="flex flex-wrap items-end gap-3 print:hidden">
          <div>
            <label htmlFor="c-emp" className="etiqueta">Empleado</label>
            <select id="c-emp" name="empleado" defaultValue={empleado.id} className="campo min-w-[16rem]">
              {lista.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.legajo ? `${e.legajo} · ` : ''}{e.apellido_nombre}{e.activo ? '' : ' (inactivo)'}
                </option>
              ))}
            </select>
          </div>
          <input type="hidden" name="mes" value={mes.clave} />
          <button className="btn">Ver</button>
        </form>
      ) : null}

      <section aria-label="Resumen del mes" className="grid grid-cols-2 gap-3 md:grid-cols-4 print:hidden">
        {tarjetas.map((t) => (
          <div key={t.etiqueta} className="panel px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-suave">{t.etiqueta}</p>
            <p className="text-3xl font-bold leading-tight tabular-nums">{t.valor}</p>
            <p className="text-xs text-suave">{t.nota}</p>
          </div>
        ))}
      </section>

      <section aria-labelledby="mes-titulo" className="print:hidden">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="mes-titulo" className="text-xl font-bold capitalize">{mes.titulo}</h2>
          <div className="flex gap-2 print:hidden">
            <Link href={enlaceMes(mes.ant)} className="btn-sec" aria-label="Mes anterior">←</Link>
            <Link href={enlaceMes(mes.sig)} className="btn-sec" aria-label="Mes siguiente">→</Link>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-suave">
          {SEMANA.map((d) => (
            <div key={d} className="py-1">{d}</div>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {celdas.map((d, i) => {
            if (d === null) return <div key={`v${i}`} />
            const fecha = fechaDia(mes.clave, d)
            const filas = porFecha[fecha] || []
            const mar = marcas[fecha] || []
            const hayTurno = filas.some((t) => t.codigo)
            const resumenCelda = hayTurno
              ? filas.filter((t) => t.codigo).map((t) => `${t.codigo}${rangoTexto(infoDe(t)) ? ` ${rangoTexto(infoDe(t))}` : ''}`).join(', ')
              : filas.some((t) => t.cambiado) ? 'turno liberado por un cambio' : 'sin turno asignado'
            return (
              <div
                key={fecha}
                aria-label={`${fechaCorta(fecha)}: ${resumenCelda}${mar.length ? `, con ${mar.length} novedad` : ''}`}
                className={`min-h-[4.75rem] break-inside-avoid rounded-md border bg-white p-1 md:min-h-[6.5rem] md:p-2 print:min-h-[3.8rem] print:p-1 ${
                  fecha === hoyStr ? 'border-acento ring-1 ring-acento' : 'border-linea'
                } ${diaSemana(fecha) === 0 ? 'bg-rose-50' : ''}`}
              >
                <div className="flex items-start justify-between">
                  <p className="text-[11px] font-medium text-suave md:text-xs">{d}</p>
                  {mar.length ? (
                    <span className="flex gap-0.5" aria-hidden="true">
                      {mar.map((m) => (
                        <span
                          key={m.id}
                          title={m.tipo === 'pendiente' ? 'Solicitud pendiente' : m.tipo === 'aviso' ? 'Aviso' : 'Cambio aplicado'}
                          className={`h-2 w-2 rounded-full ${m.tipo === 'pendiente' ? 'bg-amber-500' : m.tipo === 'aviso' ? 'bg-acento' : 'bg-black'}`}
                        />
                      ))}
                    </span>
                  ) : null}
                </div>

                <div className="mt-0.5 flex flex-col items-start gap-0.5">
                  {filas.map((t) => {
                    if (!t.codigo) {
                      return (
                        <p key={t.hotel_id} className="text-[10px] font-semibold leading-tight text-suave md:text-[11px]">
                          Turno liberado<span aria-hidden="true">*</span>
                        </p>
                      )
                    }
                    const inf = infoDe(t)
                    const trabaja = categoriaCodigo(t.codigo, inf) === 'trabajo'
                    return (
                      <div key={t.hotel_id} className="w-full">
                        <CodigoChip codigo={t.codigo} info={inf} cambiado={t.cambiado} />
                        <p className="hidden text-[11px] leading-tight text-suave md:block print:block print:text-[9px]">
                          {trabaja ? `${rangoTexto(inf)} · ${hotel[t.hotel_id] || ''}` : inf?.descripcion}
                        </p>
                      </div>
                    )
                  })}
                  {!filas.length ? <p className="text-[10px] text-suave/70 md:text-[11px]">Sin turno</p> : null}
                </div>
              </div>
            )
          })}
        </div>

        <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-suave" aria-label="Referencias">
          <li className="flex items-center gap-1">
            <span style={estiloCodigo({ horas: 8, desde: '07:00' }, 'M')} className="rounded px-1.5 py-0.5 font-bold">M</span> mañana
          </li>
          <li className="flex items-center gap-1">
            <span style={estiloCodigo({ horas: 8, desde: '15:00' }, 'T')} className="rounded px-1.5 py-0.5 font-bold">T</span> tarde
          </li>
          <li className="flex items-center gap-1">
            <span style={estiloCodigo({ horas: 8, desde: '23:00' }, 'N')} className="rounded px-1.5 py-0.5 font-bold">N</span> noche
          </li>
          <li className="flex items-center gap-1">
            <span style={estiloCodigo({ horas: 0 }, 'L')} className="rounded px-1.5 py-0.5 font-bold">L</span> franco
          </li>
          <li className="flex items-center gap-1">
            <span style={estiloCodigo({ horas: 0 }, 'V')} className="rounded px-1.5 py-0.5 font-bold">V</span> vacaciones
          </li>
          <li className="flex items-center gap-1">
            <span style={estiloCodigo({ horas: 0 }, 'E')} className="rounded px-1.5 py-0.5 font-bold">E</span> enfermedad
          </li>
          <li className="flex items-center gap-1">
            <span style={estiloCodigo({ horas: 0 }, 'A')} className="rounded px-1.5 py-0.5 font-bold">A</span> ausencia
          </li>
          <li><span className="font-bold text-tinta">*</span> modificado por un cambio aceptado</li>
          <li className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-black" /> cambio aplicado</li>
          <li className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-500" /> solicitud pendiente</li>
          <li className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-acento" /> aviso</li>
        </ul>
      </section>

      <section aria-labelledby="novedades" className="print:hidden">
        <h2 id="novedades" className="mb-2 text-xl font-bold">Novedades del mes</h2>
        {sol.error ? (
          <p className="text-sm text-suave">Los cambios de turno se ven marcados en el calendario. Para ver también el detalle de solicitudes y avisos falta ejecutar el parche 06 en Supabase.</p>
        ) : novedades.length ? (
          <ul className="space-y-2">
            {novedades.map((s) => {
              const est = s.clase === 'aviso' ? { texto: 'Aviso', clase: 'bg-sky-100 text-sky-900' } : ESTADOS_SOLICITUD[s.estado]
              return (
                <li key={s.id} className="panel break-inside-avoid p-3 text-sm">
                  <span className={`mr-2 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${est?.clase || ''}`}>{est?.texto}</span>
                  {textoNovedad(s, empleado.id)}
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="text-sm text-suave">No hay cambios, avisos ni solicitudes en este mes.</p>
        )}
      </section>

      {hoja}
    </div>
  )
}
