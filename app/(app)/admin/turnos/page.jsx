import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { DIAS_SEMANA, categoriaCodigo, diaSemana, estiloCodigo, fechaDia, parseMes, rangoTexto } from '@/lib/turnos'
import { idsAsignados, traerTodo } from '@/lib/consultas'
import Filtros from '@/components/Filtros'
import Grilla from './Grilla'
import BotonImprimir from '@/components/BotonImprimir'
import { EncabezadoReporte, TarjetasReporte } from '@/components/reporte/Reporte'
import { fmtHoras } from '@/lib/estructura'

export const metadata = { title: 'Cargar turnos' }

export default async function Turnos({ searchParams }) {
  const supabase = createClient()
  const mes = parseMes(searchParams?.mes)
  const { data: hoteles } = await supabase.from('hoteles').select('*').order('id')
  const hotelId = Number(searchParams?.hotel) || hoteles?.[0]?.id
  const grupo = searchParams?.grupo === 'Mucama' ? 'Mucama' : 'Conserje'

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
  const dias = Array.from({ length: mes.dias }, (_, i) => i + 1)

  // ---- Reporte imprimible (tarjetas + programación del mes, solo lo guardado) ----
  const infoCod = Object.fromEntries((codigos || []).map((c) => [c.codigo, c]))
  const marcadosSet = new Set(marcados)
  const resumenEmp = {}
  const total = { turnos: 0, horas: 0, francos: 0, licencias: 0, cargados: 0 }
  empleados.forEach((e) => {
    const r = { turnos: 0, horas: 0, francos: 0, licencias: 0 }
    dias.forEach((d) => {
      const cod = baseMapa[`${e.id}|${fechaDia(mes.clave, d)}`]
      if (!cod) return
      total.cargados += 1
      const cat = categoriaCodigo(cod, infoCod[cod])
      if (cat === 'trabajo') {
        r.turnos += 1
        r.horas += Number(infoCod[cod].horas) || 0
      } else if (cat === 'franco') r.francos += 1
      else if (cat === 'licencia') r.licencias += 1
    })
    resumenEmp[e.id] = r
    total.turnos += r.turnos
    total.horas += r.horas
    total.francos += r.francos
    total.licencias += r.licencias
  })
  const nombreHotel = (hoteles || []).find((h) => h.id === hotelId)?.nombre
  const nombreGrupo = grupo === 'Conserje' ? 'Conserjes' : 'Housekeeping'
  const celdasTotales = empleados.length * mes.dias
  const sinCargar = celdasTotales - total.cargados

  return (
    <div className="space-y-5">
      <EncabezadoReporte titulo={`Programación de turnos · ${mes.titulo}`} detalle={`${nombreHotel} · ${nombreGrupo}`} />
      <TarjetasReporte
        items={[
          { etiqueta: 'Personas', valor: empleados.length, nota: 'activas en este hotel y grupo' },
          { etiqueta: 'Turnos asignados', valor: total.turnos, nota: `${fmtHoras(total.horas)} hs programadas` },
          { etiqueta: 'Francos', valor: total.francos, nota: 'L y FC' },
          { etiqueta: 'Licencias y ausencias', valor: total.licencias, nota: 'V, E y A' },
          { etiqueta: 'Días sin cargar', valor: sinCargar, nota: `de ${celdasTotales} posibles`, tono: sinCargar ? 'alerta' : 'ok' },
          { etiqueta: 'Cambios aplicados', valor: marcados.length, nota: 'marcados con * en la grilla' },
        ]}
      />
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h1 className="text-2xl font-bold">Cargar turnos</h1>
        <div className="flex flex-wrap gap-2">
          <BotonImprimir />
          <a href={`/admin/exportar?mes=${mes.clave}`} className="btn-sec">Descargar Excel del mes</a>
        </div>
      </div>
      <Filtros hoteles={hoteles || []} hotelId={hotelId} grupo={grupo} mes={mes.clave} ruta="/admin/turnos" />
      {empleados.length ? (
        <div className="print:hidden">
        <Grilla
          key={`${hotelId}-${grupo}-${mes.clave}`}
          hotelId={hotelId}
          grupo={grupo}
          mesClave={mes.clave}
          dias={dias}
          empleados={empleados}
          codigos={codigos || []}
          base={baseMapa}
          marcados={marcados}
        />
        </div>
      ) : (
        <p className="panel p-4 text-sm">
          No hay empleados activos de este grupo asignados a este hotel. Asignalos en{' '}
          <Link href="/admin/estructura" className="font-semibold text-acento underline">Estructura</Link>
          {' '}o dalos de alta ahí mismo (con su ID, grupo, hotel y correo) y después volvé acá para cargar sus turnos.
        </p>
      )}

      {empleados.length ? (
        <section aria-label="Programación del mes" className="hidden print:block">
          <table className="w-full border-collapse text-[8px] leading-tight">
            <thead>
              <tr>
                <th className="border border-linea bg-papel px-1 py-0.5 text-left">Empleado</th>
                {dias.map((d) => {
                  const f = fechaDia(mes.clave, d)
                  const dom = diaSemana(f) === 0
                  return (
                    <th key={d} className={`border border-linea px-0 py-0.5 text-center ${dom ? 'bg-rose-100' : 'bg-papel'}`}>
                      <span className="block font-bold">{d}</span>
                      <span className="block font-normal text-suave">{DIAS_SEMANA[diaSemana(f)].slice(0, 1)}</span>
                    </th>
                  )
                })}
                <th className="border border-linea bg-papel px-1 py-0.5 text-right">Hs</th>
              </tr>
            </thead>
            <tbody>
              {empleados.map((e) => (
                <tr key={e.id}>
                  <th className="whitespace-nowrap border border-linea px-1 py-0.5 text-left font-medium">
                    {e.legajo ? `${e.legajo} · ` : ''}{e.alias || e.apellido_nombre}
                  </th>
                  {dias.map((d) => {
                    const f = fechaDia(mes.clave, d)
                    const cod = baseMapa[`${e.id}|${f}`]
                    const cambiado = marcadosSet.has(`${e.id}|${f}`)
                    return (
                      <td
                        key={d}
                        style={cod ? estiloCodigo(infoCod[cod], cod) : undefined}
                        className={`border border-linea px-0 py-0.5 text-center font-semibold ${cambiado ? 'outline outline-2 -outline-offset-2 outline-black' : ''}`}
                      >
                        {cod || ''}{cambiado ? '*' : ''}
                      </td>
                    )
                  })}
                  <td className="border border-linea px-1 py-0.5 text-right font-bold tabular-nums">{fmtHoras(resumenEmp[e.id].horas)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-[9px] text-suave">Las celdas con * fueron modificadas por un cambio aceptado. Los colores indican el momento del día: mañana, tarde o noche.</p>
        </section>
      ) : null}

      <details className="panel p-4" open>
        <summary className="cursor-pointer font-semibold">
          Turnos de {nombreHotel} · {nombreGrupo}
        </summary>
        <ul className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {(codigos || []).map((c) => (
            <li key={c.codigo}>
              <span className="inline-block min-w-10 font-bold">{c.codigo}</span>
              {c.descripcion}
              {rangoTexto(c) ? <span className="text-suave"> · {rangoTexto(c)} ({c.horas} hs)</span> : null}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-suave print:hidden">
          Se editan en <Link href="/admin/configuracion" className="font-semibold text-acento underline">Configuración</Link>.
        </p>
      </details>
    </div>
  )
}
