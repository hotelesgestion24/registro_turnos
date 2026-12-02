import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { parseMes, rangoTexto } from '@/lib/turnos'
import { idsAsignados, traerTodo } from '@/lib/consultas'
import Filtros from '@/components/Filtros'
import Grilla from './Grilla'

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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Cargar turnos</h1>
        <a href={`/admin/exportar?mes=${mes.clave}`} className="btn-sec">Descargar Excel del mes</a>
      </div>
      <Filtros hoteles={hoteles || []} hotelId={hotelId} grupo={grupo} mes={mes.clave} />
      {empleados.length ? (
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
      ) : (
        <p className="panel p-4 text-sm">
          No hay empleados activos de este grupo asignados a este hotel. Asignalos en{' '}
          <Link href="/admin/estructura" className="font-semibold text-acento underline">Estructura</Link>
          {' '}o dalos de alta ahí mismo (con su ID, grupo, hotel y correo) y después volvé acá para cargar sus turnos.
        </p>
      )}

      <details className="panel p-4" open>
        <summary className="cursor-pointer font-semibold">
          Turnos de {(hoteles || []).find((h) => h.id === hotelId)?.nombre} · {grupo === 'Conserje' ? 'Conserjes' : 'Housekeeping'}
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
        <p className="mt-3 text-xs text-suave">
          Se editan en <Link href="/admin/configuracion" className="font-semibold text-acento underline">Configuración</Link>.
        </p>
      </details>
    </div>
  )
}
