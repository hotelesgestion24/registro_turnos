import { createClient } from '@/lib/supabase/server'
import { contraste, diaSemana, fechaDia, horaDe, parseMes, sumarDias, DIAS_SEMANA } from '@/lib/turnos'
import Filtros from '@/components/Filtros'
import { idsAsignados, traerTodo } from '@/lib/consultas'
import BotonImprimir from '@/components/BotonImprimir'
import { EncabezadoReporte, TarjetasReporte } from '@/components/reporte/Reporte'
import { fmtHoras } from '@/lib/estructura'

export const metadata = { title: 'Resumen' }

const p2 = (n) => String(n).padStart(2, '0')

export default async function Resumen({ searchParams }) {
  const supabase = createClient()
  const mes = parseMes(searchParams?.mes)
  const { data: hoteles } = await supabase.from('hoteles').select('*').order('id')
  const hotelId = Number(searchParams?.hotel) || hoteles?.[0]?.id
  const grupo = searchParams?.grupo === 'Mucama' ? 'Mucama' : 'Conserje'

  // En el resumen de conserjes también aparecen las mucamas marcadas como "también conserje"
  let consultaEmpleados = supabase.from('perfiles').select('id,legajo,alias,apellido_nombre,color,grupo').eq('rol', 'empleado')
  consultaEmpleados = grupo === 'Conserje'
    ? consultaEmpleados.or('grupo.eq.Conserje,and(grupo.eq.Mucama,tambien_conserje.eq.true)')
    : consultaEmpleados.eq('grupo', grupo)

  const [{ data: codigos }, { data: empleados }, turnos, asignados, { data: previos }] = await Promise.all([
    supabase.from('codigos_turno').select('*').eq('hotel_id', hotelId),
    consultaEmpleados.order('legajo'),
    traerTodo(() =>
      supabase.from('v_turnos').select('empleado_id,fecha,codigo,cambiado').eq('hotel_id', hotelId).gte('fecha', mes.desde).lte('fecha', mes.hasta)
        .order('empleado_id').order('fecha')
    ),
    idsAsignados(supabase, hotelId),
    supabase.from('v_turnos').select('empleado_id,fecha,codigo').eq('hotel_id', hotelId).eq('fecha', sumarDias(mes.desde, -1)),
  ])

  // Las referencias muestran solo a quienes trabajan en este hotel (o tienen turnos en el mes)
  const conTurnos = new Set(turnos.map((t) => t.empleado_id))
  const visibles = asignados
    ? (empleados || []).filter((e) => asignados.includes(e.id) || conTurnos.has(e.id))
    : empleados || []

  const info = Object.fromEntries((codigos || []).map((c) => [c.codigo, c]))
  const emp = Object.fromEntries((empleados || []).map((e) => [e.id, e]))
  const trabajan = (codigos || []).filter((c) => Number(c.horas) > 0 && c.desde)
  const inicio = trabajan.length ? Math.min(...trabajan.map((c) => Math.floor(horaDe(c.desde)))) : 7
  // Igual que la planilla: la franja llega hasta donde termina el turno más largo (p. ej. NM de 23 a 15)
  const fin = trabajan.length ? Math.max(...trabajan.map((c) => horaDe(c.desde) + Number(c.horas))) : inicio + 24
  const horas = Array.from({ length: Math.max(24, Math.ceil(fin) - inicio) }, (_, i) => inicio + i)

  // matriz[fecha][hora] = [{ legajo, color, cambiado }]
  const matriz = {}
  turnos.forEach((t) => {
    const e = emp[t.empleado_id]
    const c = t.codigo ? info[t.codigo] : null
    if (!e || !c || !(Number(c.horas) > 0) || !c.desde) return
    // Cada grupo cuenta sus propios códigos. Una mucama que cubre como conserje cuenta solo con
    // códigos de conserje: los compartidos ("Ambos") no distinguen si trabajó de mucama o de conserje.
    const prestada = grupo === 'Conserje' && e.grupo === 'Mucama'
    if (c.grupo !== grupo && !(c.grupo === 'Ambos' && !prestada)) return
    const ini = Math.floor(horaDe(c.desde))
    const fin = horaDe(c.desde) + Number(c.horas)
    for (let h = ini; h < fin; h++) {
      if (h < inicio || h >= inicio + horas.length) continue
      ;((matriz[t.fecha] ||= {})[h] ||= []).push({ legajo: e.legajo, color: e.color, cambiado: t.cambiado, nombre: e.apellido_nombre })
    }
  })

  const dias = Array.from({ length: mes.dias }, (_, i) => i + 1)
  const hayCambios = turnos.some((t) => t.cambiado)

  // ---- Indicadores del reporte (hora real del día: lo que pasa de las 24 cuenta en el día siguiente) ----
  const cuenta = (t) => {
    const e = emp[t.empleado_id]
    const c = t.codigo ? info[t.codigo] : null
    if (!e || !c || !(Number(c.horas) > 0) || !c.desde) return null
    const prestada = grupo === 'Conserje' && e.grupo === 'Mucama'
    if (c.grupo !== grupo && !(c.grupo === 'Ambos' && !prestada)) return null
    return c
  }
  const cubiertas = new Set()
  let horasTrabajadas = 0
  const personasConTurno = new Set()
  ;[...turnos, ...(previos || [])].forEach((t) => {
    const c = cuenta(t)
    if (!c) return
    const delMes = t.fecha >= mes.desde && t.fecha <= mes.hasta
    if (delMes) {
      horasTrabajadas += Number(c.horas)
      personasConTurno.add(t.empleado_id)
    }
    const ini = Math.floor(horaDe(c.desde))
    const fin = horaDe(c.desde) + Number(c.horas)
    for (let h = ini; h < fin; h++) {
      const f = h >= 24 ? sumarDias(t.fecha, 1) : t.fecha
      if (f >= mes.desde && f <= mes.hasta) cubiertas.add(`${f}|${h % 24}`)
    }
  })
  const horasMes = mes.dias * 24
  const horasSinCobertura = horasMes - cubiertas.size
  const diasConHuecos = dias.filter((d) => {
    const f = fechaDia(mes.clave, d)
    for (let h = 0; h < 24; h++) if (!cubiertas.has(`${f}|${h}`)) return true
    return false
  }).length
  const pctCobertura = Math.round((cubiertas.size / horasMes) * 1000) / 10
  const nombreHotel = (hoteles || []).find((h) => h.id === hotelId)?.nombre
  const nombreGrupo = grupo === 'Conserje' ? 'Conserjes' : 'Housekeeping'
  const tarjetas = [
    ...(grupo === 'Conserje'
      ? [
          { etiqueta: 'Cobertura de conserjería', valor: `${pctCobertura.toLocaleString('es-AR')} %`, nota: `${fmtHoras(cubiertas.size)} de ${fmtHoras(horasMes)} hs del mes`, tono: horasSinCobertura ? 'alerta' : 'ok' },
          { etiqueta: 'Horas sin conserje', valor: fmtHoras(horasSinCobertura), nota: horasSinCobertura ? `en ${diasConHuecos} ${diasConHuecos === 1 ? 'día' : 'días'}` : 'todo el mes cubierto', tono: horasSinCobertura ? 'alerta' : 'ok' },
        ]
      : []),
    { etiqueta: 'Horas trabajadas', valor: fmtHoras(horasTrabajadas), nota: 'suma de todos los turnos' },
    { etiqueta: 'Personas con turnos', valor: personasConTurno.size },
    { etiqueta: 'Turnos modificados', valor: turnos.filter((t) => t.cambiado && t.codigo).length, nota: 'por cambios aceptados (*)' },
  ]

  return (
    <div className="space-y-5">
      <EncabezadoReporte titulo={`Resumen de cobertura · ${mes.titulo}`} detalle={`${nombreHotel} · ${nombreGrupo}`} />
      <TarjetasReporte items={tarjetas} />
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h1 className="text-2xl font-bold">Resumen de cobertura</h1>
        <BotonImprimir />
      </div>
      <Filtros hoteles={hoteles || []} hotelId={hotelId} grupo={grupo} mes={mes.clave} ruta="/admin/resumen" />

      <p className="text-sm text-suave print:text-[10px]">
        Cada número es el ID de quien cubre esa hora, con su color. Los turnos modificados por un cambio aceptado
        llevan borde grueso, negrita y asterisco (*).
        {grupo === 'Conserje' ? ' Las horas sin conserje se marcan en rojo claro.' : ''}
      </p>

      <div className="max-h-[70vh] overflow-auto rounded-lg border border-linea bg-white print:max-h-none print:overflow-visible print:border-0">
        <table className="border-separate border-spacing-0 text-xs print:w-full print:text-[7px]">
          <thead>
            <tr>
              <th className="sticky left-0 top-0 z-20 border-b border-r border-linea bg-white px-2 py-1 text-left print:px-1 print:py-0">Hora</th>
              {dias.map((d) => {
                const f = fechaDia(mes.clave, d)
                const dom = diaSemana(f) === 0
                return (
                  <th key={d} className={`sticky top-0 z-10 min-w-[3rem] border-b border-linea px-1 py-1 text-center print:min-w-0 print:px-0 print:py-0 ${dom ? 'bg-rose-50' : 'bg-white'}`}>
                    <span className="block font-bold">{d}</span>
                    <span className="block font-normal text-suave">{DIAS_SEMANA[diaSemana(f)]}</span>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {horas.map((h) => (
              <tr key={h}>
                <th className="sticky left-0 z-10 border-b border-r border-linea bg-white px-2 py-1 text-left font-medium tabular-nums print:px-1 print:py-0">
                  {p2(h % 24)}:00
                  {h >= 24 ? <span className="ml-1 text-[10px] font-normal text-suave">+1</span> : null}
                </th>
                {dias.map((d) => {
                  const f = fechaDia(mes.clave, d)
                  const lista = (matriz[f]?.[h] || []).slice().sort((a, b) => a.legajo - b.legajo)
                  const vacia = lista.length === 0
                  return (
                    <td
                      key={d}
                      className={`border-b border-linea p-0.5 align-top print:p-0 ${vacia && grupo === 'Conserje' ? 'bg-rose-50' : ''}`}
                    >
                      <div className="flex flex-wrap justify-center gap-0.5">
                        {lista.map((x, i) => (
                          <span
                            key={i}
                            title={x.nombre}
                            style={{ background: x.color, color: contraste(x.color) }}
                            className={`inline-flex min-w-[1.6rem] items-center justify-center rounded px-1 py-0.5 text-[11px] leading-none print:min-w-0 print:px-0.5 print:py-0 print:text-[7px] ${
                              x.cambiado ? 'border-[3px] border-black font-extrabold print:border-[1.5px]' : 'border-[3px] border-transparent font-semibold print:border-[1.5px]'
                            }`}
                          >
                            {x.legajo}
                            {x.cambiado ? '*' : ''}
                          </span>
                        ))}
                      </div>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section aria-labelledby="refs">
        <h2 id="refs" className="mb-2 text-sm font-semibold">Referencias</h2>
        <ul className="flex flex-wrap gap-2 text-xs">
          {visibles.map((e) => (
            <li key={e.id} className="flex items-center gap-1.5 rounded-full border border-linea bg-white py-1 pl-1 pr-3">
              <span style={{ background: e.color, color: contraste(e.color) }} className="inline-flex min-w-[1.6rem] items-center justify-center rounded-full px-1.5 py-0.5 font-semibold">
                {e.legajo}
              </span>
              {e.alias || e.apellido_nombre}
            </li>
          ))}
        </ul>
        {!hayCambios ? <p className="mt-3 text-xs text-suave">No hay cambios aceptados en este mes.</p> : null}
      </section>
    </div>
  )
}
