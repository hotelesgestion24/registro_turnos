import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { categoriaCodigo, fechaDia, parseMes, rangoTexto } from '@/lib/turnos'
import { idsAsignados, traerTodo } from '@/lib/consultas'
import Filtros from '@/components/Filtros'
import Grilla from './Grilla'
import BotonImprimir from '@/components/BotonImprimir'
import TablaProgramacion from '@/components/TablaProgramacion'
import { EncabezadoReporte, TarjetasReporte } from '@/components/reporte/Reporte'
import { fmtHoras } from '@/lib/estructura'

export const metadata = { title: 'Cargar turnos' }

const NOMBRE_GRUPO = { Conserje: 'Conserjes', Mucama: 'Housekeeping' }

// Trae lo necesario de un hotel y un grupo: códigos, programación guardada, cambios y personas.
async function cargar(supabase, mes, hotelId, grupo) {
  const asignados = await idsAsignados(supabase, hotelId)

  const [{ data: codigos }, base, { data: efectos }] = await Promise.all([
    supabase.from('codigos_turno').select('*').eq('hotel_id', hotelId).in('grupo', [grupo, 'Ambos']).order('horas', { ascending: false }).order('codigo'),
    // Por tandas: Supabase corta en 1000 filas y un mes con muchas personas puede pasarse
    traerTodo(() =>
      supabase.from('turnos').select('empleado_id,fecha,codigo').eq('hotel_id', hotelId).gte('fecha', mes.desde).lte('fecha', mes.hasta)
        .order('empleado_id').order('fecha')
    ),
    supabase.from('efectos_cambio').select('empleado_id,fecha').eq('hotel_id', hotelId).gte('fecha', mes.desde).lte('fecha', mes.hasta),
  ])

  // Solo las personas asignadas a este hotel (y las que ya tienen turnos cargados acá, para que no se pierdan)
  const ids = asignados ? [...new Set([...asignados, ...base.map((t) => t.empleado_id)])] : null
  let empleados = []
  if (!ids || ids.length) {
    // En la grilla de conserjes también aparecen las mucamas marcadas como "también conserje"
    let consulta = supabase.from('perfiles').select('id,legajo,alias,apellido_nombre,color,grupo').eq('rol', 'empleado').eq('activo', true)
    consulta = grupo === 'Conserje'
      ? consulta.or('grupo.eq.Conserje,and(grupo.eq.Mucama,tambien_conserje.eq.true)')
      : consulta.eq('grupo', grupo)
    if (ids) consulta = consulta.in('id', ids)
    const { data } = await consulta.order('legajo')
    empleados = data || []
  }

  const baseMapa = {}
  base.forEach((t) => {
    baseMapa[`${t.empleado_id}|${t.fecha}`] = t.codigo
  })
  const marcados = (efectos || []).map((e) => `${e.empleado_id}|${e.fecha}`)
  return { hotelId, grupo, codigos: codigos || [], empleados, baseMapa, marcados }
}

export default async function Turnos({ searchParams }) {
  const supabase = createClient()
  const mes = parseMes(searchParams?.mes)
  const { data: hoteles } = await supabase.from('hoteles').select('*').order('id')
  const todosHoteles = searchParams?.hotel === 'todos'
  const todosGrupos = searchParams?.grupo === 'todos'
  const hotelId = todosHoteles ? 'todos' : Number(searchParams?.hotel) || hoteles?.[0]?.id
  const grupo = todosGrupos ? 'todos' : searchParams?.grupo === 'Mucama' ? 'Mucama' : 'Conserje'

  // Una combinación hotel + grupo = una grilla. Con "Todos" se muestran varias, de solo lectura.
  const combos = []
  ;(todosHoteles ? hoteles || [] : (hoteles || []).filter((h) => h.id === hotelId)).forEach((h) => {
    ;(todosGrupos ? ['Conserje', 'Mucama'] : [grupo]).forEach((g) => combos.push({ hotel: h, grupo: g }))
  })
  const datos = await Promise.all(combos.map((c) => cargar(supabase, mes, c.hotel.id, c.grupo)))
  const dias = Array.from({ length: mes.dias }, (_, i) => i + 1)
  const unica = datos.length === 1

  // ---- Reporte para imprimir o guardar en PDF: una hoja por hotel, con sus propias tarjetas ----
  const totalesDe = (ds) => {
    const t = { turnos: 0, horas: 0, francos: 0, licencias: 0, cargados: 0, posibles: 0, cambios: 0, personas: new Set() }
    ds.forEach((d) => {
      const infoCod = Object.fromEntries(d.codigos.map((c) => [c.codigo, c]))
      t.posibles += d.empleados.length * mes.dias
      t.cambios += d.marcados.length
      d.empleados.forEach((e) => {
        t.personas.add(e.id)
        dias.forEach((dia) => {
          const cod = d.baseMapa[`${e.id}|${fechaDia(mes.clave, dia)}`]
          if (!cod) return
          t.cargados += 1
          const cat = categoriaCodigo(cod, infoCod[cod])
          if (cat === 'trabajo') {
            t.turnos += 1
            t.horas += Number(infoCod[cod].horas) || 0
          } else if (cat === 'franco') t.francos += 1
          else if (cat === 'licencia') t.licencias += 1
        })
      })
    })
    return t
  }
  const hotelesVista = [...new Set(datos.map((d) => d.hotelId))].map((id) => (hoteles || []).find((h) => h.id === id))
  const nombreHotel = todosHoteles ? 'Todos los hoteles' : combos[0]?.hotel.nombre
  const nombreGrupo = todosGrupos ? 'Conserjes y housekeeping' : NOMBRE_GRUPO[grupo]
  const titulo = (d) => `${(hoteles || []).find((h) => h.id === d.hotelId)?.nombre} · ${NOMBRE_GRUPO[d.grupo]}`
  const infoDe = (d) => Object.fromEntries(d.codigos.map((c) => [c.codigo, c]))

  return (
    <div className="space-y-5">
      {/* Solo se ve al imprimir: una hoja por hotel */}
      <div className="hidden print:block">
        {hotelesVista.map((h, i) => {
          const ds = datos.filter((d) => d.hotelId === h.id)
          const t = totalesDe(ds)
          const sinCargar = t.posibles - t.cargados
          return (
            <section key={h.id} aria-label={h.nombre} className={`space-y-3 ${i ? 'break-before-page' : ''}`}>
              <EncabezadoReporte
                titulo={`${h.nombre} · Programación de turnos · ${mes.titulo}`}
                detalle={todosGrupos ? 'Conserjes y housekeeping' : NOMBRE_GRUPO[grupo]}
              />
              <TarjetasReporte
                items={[
                  { etiqueta: 'Personas', valor: t.personas.size, nota: 'activas en este hotel' },
                  { etiqueta: 'Turnos asignados', valor: t.turnos, nota: `${fmtHoras(t.horas)} hs programadas` },
                  { etiqueta: 'Francos', valor: t.francos, nota: 'L y FC' },
                  { etiqueta: 'Licencias y ausencias', valor: t.licencias, nota: 'V, E y A' },
                  { etiqueta: 'Días sin cargar', valor: sinCargar, nota: `de ${t.posibles} posibles`, tono: sinCargar ? 'alerta' : 'ok' },
                  { etiqueta: 'Cambios aplicados', valor: t.cambios, nota: 'marcados con * en la grilla' },
                ]}
              />
              {ds.map((d) => (
                <div key={d.grupo}>
                  <h2 className="mb-1 text-sm font-bold">{NOMBRE_GRUPO[d.grupo]}</h2>
                  {d.empleados.length ? (
                    <TablaProgramacion
                      empleados={d.empleados} dias={dias} mesClave={mes.clave} base={d.baseMapa}
                      marcados={d.marcados} infoCod={infoDe(d)}
                    />
                  ) : (
                    <p className="text-xs text-suave">No hay empleados activos de este grupo asignados a este hotel.</p>
                  )}
                </div>
              ))}
              <p className="text-[9px] text-suave">Las celdas con * fueron modificadas por un cambio aceptado. Los colores indican el momento del día: mañana, tarde o noche.</p>
            </section>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h1 className="text-2xl font-bold">Cargar turnos</h1>
        <div className="flex flex-wrap gap-2">
          <BotonImprimir />
          <a href={`/admin/exportar?mes=${mes.clave}`} className="btn-sec">Descargar Excel del mes</a>
        </div>
      </div>
      <Filtros hoteles={hoteles || []} hotelId={hotelId} grupo={grupo} mes={mes.clave} ruta="/admin/turnos?hotel=todos&grupo=todos" />

      {unica ? (
        <div className="space-y-5 print:hidden">
          {datos[0].empleados.length ? (
            <Grilla
              key={`${datos[0].hotelId}-${datos[0].grupo}-${mes.clave}`}
              hotelId={datos[0].hotelId}
              grupo={datos[0].grupo}
              mesClave={mes.clave}
              dias={dias}
              empleados={datos[0].empleados}
              codigos={datos[0].codigos}
              base={datos[0].baseMapa}
              marcados={datos[0].marcados}
            />
          ) : (
            <p className="panel p-4 text-sm">
              No hay empleados activos de este grupo asignados a este hotel. Asignalos en{' '}
              <Link href="/admin/estructura" className="font-semibold text-acento underline">Estructura</Link>
              {' '}o dalos de alta ahí mismo (con su ID, grupo, hotel y correo) y después volvé acá para cargar sus turnos.
            </p>
          )}

          <details className="panel p-4" open>
            <summary className="cursor-pointer font-semibold">Turnos de {nombreHotel} · {nombreGrupo}</summary>
            <ul className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {datos[0].codigos.map((c) => (
                <li key={c.codigo}>
                  <span className="inline-block min-w-10 font-bold">{c.codigo}</span>
                  {c.descripcion}
                  {rangoTexto(c) ? <span className="text-suave"> · {rangoTexto(c)} ({c.horas} hs)</span> : null}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-suave">
              Se editan en <Link href="/admin/configuracion" className="font-semibold text-acento underline">Configuración</Link>.
            </p>
          </details>
        </div>
      ) : (
        <div className="space-y-5 print:hidden">
          <p className="panel p-3 text-sm text-suave">
            Estás viendo todos los turnos juntos (solo lectura). Para cargar o editar, elegí un hotel y un grupo.
          </p>
          {datos.map((d) => (
            <section key={`${d.hotelId}-${d.grupo}`} aria-label={titulo(d)}>
              <h2 className="mb-2 text-lg font-bold">{titulo(d)}</h2>
              {d.empleados.length ? (
                <TablaProgramacion
                  empleados={d.empleados} dias={dias} mesClave={mes.clave} base={d.baseMapa}
                  marcados={d.marcados} infoCod={infoDe(d)}
                />
              ) : (
                <p className="panel p-3 text-sm text-suave">No hay empleados activos de este grupo asignados a este hotel.</p>
              )}
            </section>
          ))}
          <p className="text-xs text-suave">Las celdas con * fueron modificadas por un cambio aceptado.</p>
        </div>
      )}
    </div>
  )
}
