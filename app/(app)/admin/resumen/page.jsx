import { Fragment } from 'react'
import { createClient } from '@/lib/supabase/server'
import { contraste, diaSemana, fechaDia, horaDe, parseMes, sumarDias, DIAS_SEMANA } from '@/lib/turnos'
import Filtros from '@/components/Filtros'
import { idsAsignados, traerTodo } from '@/lib/consultas'
import BotonImprimir from '@/components/BotonImprimir'
import HojaImpresion from '@/components/reporte/HojaImpresion'
import { fmtHoras } from '@/lib/estructura'

export const metadata = { title: 'Resumen' }

const p2 = (n) => String(n).padStart(2, '0')
const NOMBRE_GRUPO = { Conserje: 'Conserjes', Mucama: 'Housekeeping' }

// Calcula la cobertura de un hotel y un grupo: matriz día × hora, horas cubiertas e indicadores.
async function cargar(supabase, mes, hotel, grupo) {
  const hotelId = hotel.id
  // En el resumen de conserjes también aparecen las mucamas marcadas como "también conserje"
  let consultaEmpleados = supabase.from('perfiles').select('id,legajo,alias,apellido_nombre,color,grupo')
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

  // Cada grupo cuenta sus propios códigos. Una mucama que cubre como conserje cuenta solo con
  // códigos de conserje: los compartidos ("Ambos") no distinguen si trabajó de mucama o de conserje.
  const cuenta = (t) => {
    const e = emp[t.empleado_id]
    const c = t.codigo ? info[t.codigo] : null
    if (!e || !c || !(Number(c.horas) > 0) || !c.desde) return null
    const prestada = grupo === 'Conserje' && e.grupo === 'Mucama'
    if (c.grupo !== grupo && !(c.grupo === 'Ambos' && !prestada)) return null
    return c
  }

  // matriz[fecha][hora] = [{ legajo, color, cambiado }]
  const matriz = {}
  turnos.forEach((t) => {
    const c = cuenta(t)
    if (!c) return
    const e = emp[t.empleado_id]
    const ini = Math.floor(horaDe(c.desde))
    const finT = horaDe(c.desde) + Number(c.horas)
    for (let h = ini; h < finT; h++) {
      if (h < inicio || h >= inicio + horas.length) continue
      ;((matriz[t.fecha] ||= {})[h] ||= []).push({ legajo: e.legajo, color: e.color, cambiado: t.cambiado, nombre: e.apellido_nombre })
    }
  })

  // Horas reales del día cubiertas (lo que pasa de las 24 cuenta en el día siguiente)
  const cubiertas = new Set()
  let horasTrabajadas = 0
  const personas = new Set()
  ;[...turnos, ...(previos || [])].forEach((t) => {
    const c = cuenta(t)
    if (!c) return
    if (t.fecha >= mes.desde && t.fecha <= mes.hasta) {
      horasTrabajadas += Number(c.horas)
      personas.add(t.empleado_id)
    }
    const ini = Math.floor(horaDe(c.desde))
    const finT = horaDe(c.desde) + Number(c.horas)
    for (let h = ini; h < finT; h++) {
      const f = h >= 24 ? sumarDias(t.fecha, 1) : t.fecha
      if (f >= mes.desde && f <= mes.hasta) cubiertas.add(`${f}|${h % 24}`)
    }
  })
  const horasMes = mes.dias * 24
  const diasConHuecos = Array.from({ length: mes.dias }, (_, i) => fechaDia(mes.clave, i + 1)).filter((f) => {
    for (let h = 0; h < 24; h++) if (!cubiertas.has(`${f}|${h}`)) return true
    return false
  }).length

  return {
    hotel, grupo, visibles, horas, inicio, matriz,
    hayCambios: turnos.some((t) => t.cambiado),
    modificados: turnos.filter((t) => t.cambiado && t.codigo).length,
    horasTrabajadas, personas, cubiertas: cubiertas.size, horasMes,
    sinCobertura: horasMes - cubiertas.size, diasConHuecos,
  }
}

function Matriz({ d, mes, dias }) {
  const { grupo, horas, inicio, matriz } = d
  return (
    <div className="max-h-[70vh] overflow-auto rounded-lg border border-linea bg-white print:max-h-none print:overflow-visible print:border-0">
      <table className="border-separate border-spacing-0 text-xs print:w-full print:text-[7px]">
        <thead>
          <tr>
            <th className="sticky left-0 top-0 z-20 border-b border-r border-linea bg-white px-2 py-1 text-left print:px-1 print:py-0">Hora</th>
            {dias.map((dia) => {
              const f = fechaDia(mes.clave, dia)
              const dom = diaSemana(f) === 0
              return (
                <th key={dia} className={`sticky top-0 z-10 min-w-[3rem] border-b border-linea px-1 py-1 text-center print:min-w-0 print:px-0 print:py-0 ${dom ? 'bg-rose-50' : 'bg-white'}`}>
                  <span className="block font-bold">{dia}</span>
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
              {dias.map((dia) => {
                const f = fechaDia(mes.clave, dia)
                const lista = (matriz[f]?.[h] || []).slice().sort((a, b) => a.legajo - b.legajo)
                const vacia = lista.length === 0
                return (
                  <td key={dia} className={`border-b border-linea p-0.5 align-top print:p-0 ${vacia && grupo === 'Conserje' ? 'bg-rose-50' : ''}`}>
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
  )
}

// ---- Impresión: una hoja por hotel, ajustada al tamaño de papel elegido ----

// En housekeeping se recortan las horas vacías del principio y del final del día (en conserjes se ven todas,
// porque una hora vacía es una hora sin cobertura). Así entran más filas legibles en la hoja.
function horasImpresion(d, mes, dias) {
  if (d.grupo === 'Conserje') return d.horas
  const usada = (h) => dias.some((dia) => (d.matriz[fechaDia(mes.clave, dia)]?.[h] || []).length > 0)
  const con = d.horas.filter(usada)
  if (!con.length) return d.horas
  return d.horas.filter((h) => h >= con[0] && h <= con[con.length - 1])
}

function MatrizImpresion({ d, mes, dias, horas }) {
  const { grupo, matriz } = d
  return (
    <div className="hoja-matriz">
      <table>
        <thead>
          <tr>
            <th>Hora</th>
            {dias.map((dia) => {
              const f = fechaDia(mes.clave, dia)
              return (
                <th key={dia} className={diaSemana(f) === 0 ? 'dom' : ''}>
                  {dia}
                  <span className="s">{DIAS_SEMANA[diaSemana(f)]}</span>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {horas.map((h) => (
            <tr key={h}>
              <th>
                {p2(h % 24)}:00{h >= 24 ? <small> +1</small> : null}
              </th>
              {dias.map((dia) => {
                const lista = (matriz[fechaDia(mes.clave, dia)]?.[h] || []).slice().sort((a, b) => a.legajo - b.legajo)
                return (
                  <td key={dia} className={!lista.length && grupo === 'Conserje' ? 'sin' : ''}>
                    {lista.map((x, i) => (
                      <span key={i} className={`hoja-chip${x.cambiado ? ' cambiado' : ''}`} style={{ background: x.color, color: contraste(x.color) }}>
                        {x.legajo}
                        {x.cambiado ? '*' : ''}
                      </span>
                    ))}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default async function Resumen({ searchParams }) {
  const supabase = createClient()
  const mes = parseMes(searchParams?.mes)
  const { data: hoteles } = await supabase.from('hoteles').select('*').order('id')
  const todosHoteles = searchParams?.hotel === 'todos'
  const todosGrupos = searchParams?.grupo === 'todos'
  const hotelId = todosHoteles ? 'todos' : Number(searchParams?.hotel) || hoteles?.[0]?.id
  const grupo = todosGrupos ? 'todos' : searchParams?.grupo === 'Mucama' ? 'Mucama' : 'Conserje'

  // Una combinación hotel + grupo = una matriz. Con "Todos" se muestran varias, una debajo de otra.
  const combos = []
  ;(todosHoteles ? hoteles || [] : (hoteles || []).filter((h) => h.id === hotelId)).forEach((h) => {
    ;(todosGrupos ? ['Conserje', 'Mucama'] : [grupo]).forEach((g) => combos.push({ hotel: h, grupo: g }))
  })
  const datos = await Promise.all(combos.map((c) => cargar(supabase, mes, c.hotel, c.grupo)))
  const dias = Array.from({ length: mes.dias }, (_, i) => i + 1)
  const titulo = (d) => `${d.hotel.nombre} · ${NOMBRE_GRUPO[d.grupo]}`
  const unica = datos.length === 1
  const hotelesVista = [...new Map(datos.map((d) => [d.hotel.id, d.hotel])).values()]

  // Indicadores de un hotel (uno o dos grupos), para el reporte impreso
  const tarjetasDe = (ds) => {
    const personas = new Set()
    ds.forEach((d) => d.personas.forEach((p) => personas.add(p)))
    return [
      ...ds
        .filter((d) => d.grupo === 'Conserje')
        .flatMap((d) => {
          const pct = Math.round((d.cubiertas / d.horasMes) * 1000) / 10
          return [
            { etiqueta: 'Cobertura conserjería', valor: `${pct.toLocaleString('es-AR')} %`, nota: `${fmtHoras(d.cubiertas)} de ${fmtHoras(d.horasMes)} hs del mes`, tono: d.sinCobertura ? 'alerta' : 'ok' },
            { etiqueta: 'Horas sin conserje', valor: fmtHoras(d.sinCobertura), nota: d.sinCobertura ? `en ${d.diasConHuecos} ${d.diasConHuecos === 1 ? 'día' : 'días'}` : 'todo el mes cubierto', tono: d.sinCobertura ? 'alerta' : 'ok' },
          ]
        }),
      { etiqueta: 'Horas trabajadas', valor: fmtHoras(ds.reduce((t, d) => t + d.horasTrabajadas, 0)), nota: 'suma de todos los turnos' },
      { etiqueta: 'Personas con turnos', valor: personas.size },
      { etiqueta: 'Turnos modificados', valor: ds.reduce((t, d) => t + d.modificados, 0), nota: 'por cambios aceptados (*)' },
    ]
  }

  return (
    <div className="space-y-5 print:!mt-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h1 className="text-2xl font-bold">Resumen de cobertura</h1>
        <BotonImprimir />
      </div>
      <Filtros hoteles={hoteles || []} hotelId={hotelId} grupo={grupo} mes={mes.clave} ruta="/admin/resumen?hotel=todos&grupo=todos" />

      <p className="text-sm text-suave print:hidden">
        Cada número es el ID de quien cubre esa hora, con su color. Los turnos modificados por un cambio aceptado
        llevan borde grueso, negrita y asterisco (*). Las horas sin conserje se marcan en rojo claro.
      </p>

      {hotelesVista.map((h) => {
        const ds = datos.filter((d) => d.hotel.id === h.id)

        // Datos de la hoja impresa de este hotel
        const horasPor = ds.map((d) => horasImpresion(d, mes, dias))
        const filas = horasPor.reduce((t, hs) => t + hs.length + 1, 0)
        const gente = [...new Map(ds.flatMap((d) => d.visibles).map((e) => [e.id, e])).values()].sort(
          (a, b) => (a.legajo ?? 1e9) - (b.legajo ?? 1e9)
        )
        const lineasRefs = Math.ceil(gente.length / 11)
        const reserva = 21 + lineasRefs * 1.7 + (ds.length > 1 ? ds.length * 2.3 + 1 : 0)

        return (
          <Fragment key={h.id}>
            {/* Pantalla */}
            <div className="space-y-5 print:hidden">
              {ds.map((d) => (
                <section key={`${d.hotel.id}-${d.grupo}`} aria-label={titulo(d)} className="space-y-3">
                  {unica ? null : <h2 className="text-lg font-bold">{titulo(d)}</h2>}
                  <Matriz d={d} mes={mes} dias={dias} />
                  <div>
                    <h3 className="mb-2 text-sm font-semibold">Referencias{unica ? '' : ` · ${titulo(d)}`}</h3>
                    <ul className="flex flex-wrap gap-2 text-xs">
                      {d.visibles.map((e) => (
                        <li key={e.id} className="flex items-center gap-1.5 rounded-full border border-linea bg-white py-1 pl-1 pr-3">
                          <span style={{ background: e.color, color: contraste(e.color) }} className="inline-flex min-w-[1.6rem] items-center justify-center rounded-full px-1.5 py-0.5 font-semibold">
                            {e.legajo}
                          </span>
                          {e.alias || e.apellido_nombre}
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>
              ))}
            </div>

            {/* Impresión / PDF: una sola hoja por hotel, del tamaño de papel que se elija */}
            <HojaImpresion
              titulo={`${h.nombre} · Resumen de cobertura · ${mes.titulo}`}
              detalle={ds.map((d) => NOMBRE_GRUPO[d.grupo]).join(' y ')}
              tarjetas={tarjetasDe(ds)}
              filas={filas}
              columnas={dias.length + 1}
              reserva={reserva}
            >
              {ds.map((d, i) => (
                <section key={d.grupo} className="hoja-grupo" style={{ flexGrow: horasPor[i].length + 1 }}>
                  {ds.length > 1 ? <h2>{NOMBRE_GRUPO[d.grupo]}</h2> : null}
                  <MatrizImpresion d={d} mes={mes} dias={dias} horas={horasPor[i]} />
                </section>
              ))}
              <ul className="hoja-refs" aria-label="Referencias">
                {gente.map((e) => (
                  <li key={e.id}>
                    <span style={{ background: e.color, color: contraste(e.color) }}>{e.legajo}</span>
                    {e.alias || e.apellido_nombre}
                  </li>
                ))}
              </ul>
              <p className="hoja-nota">
                Cada número es el ID de quien cubre esa hora. Los turnos con * fueron modificados por un cambio aceptado. Las horas sin conserje se marcan en rojo claro.
              </p>
            </HojaImpresion>
          </Fragment>
        )
      })}
      {!datos.some((d) => d.hayCambios) ? <p className="text-xs text-suave print:hidden">No hay cambios aceptados en este mes.</p> : null}
    </div>
  )
}
