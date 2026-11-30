import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { parseMes, rangoTexto } from '@/lib/turnos'
import Filtros from '@/components/Filtros'
import Grilla from './Grilla'

export const metadata = { title: 'Cargar turnos' }

export default async function Turnos({ searchParams }) {
  const supabase = createClient()
  const mes = parseMes(searchParams?.mes)
  const { data: hoteles } = await supabase.from('hoteles').select('*').order('id')
  const hotelId = Number(searchParams?.hotel) || hoteles?.[0]?.id
  const grupo = searchParams?.grupo === 'Mucama' ? 'Mucama' : 'Conserje'

  // En la grilla de conserjes también aparecen las mucamas marcadas como "también conserje"
  let consultaEmpleados = supabase.from('perfiles').select('id,legajo,alias,apellido_nombre,color,grupo').eq('rol', 'empleado').eq('activo', true)
  consultaEmpleados = grupo === 'Conserje'
    ? consultaEmpleados.or('grupo.eq.Conserje,and(grupo.eq.Mucama,tambien_conserje.eq.true)')
    : consultaEmpleados.eq('grupo', grupo)

  const [{ data: codigos }, { data: empleados }, { data: base }, { data: efectos }] = await Promise.all([
    supabase.from('codigos_turno').select('*').eq('hotel_id', hotelId).in('grupo', [grupo, 'Ambos']).order('horas', { ascending: false }).order('codigo'),
    consultaEmpleados.order('legajo'),
    supabase.from('turnos').select('empleado_id,fecha,codigo').eq('hotel_id', hotelId).gte('fecha', mes.desde).lte('fecha', mes.hasta),
    supabase.from('efectos_cambio').select('empleado_id,fecha').eq('hotel_id', hotelId).gte('fecha', mes.desde).lte('fecha', mes.hasta),
  ])

  const baseMapa = {}
  ;(base || []).forEach((t) => {
    baseMapa[`${t.empleado_id}|${t.fecha}`] = t.codigo
  })
  const marcados = (efectos || []).map((e) => `${e.empleado_id}|${e.fecha}`)
  const dias = Array.from({ length: mes.dias }, (_, i) => i + 1)

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Cargar turnos</h1>
      <Filtros hoteles={hoteles || []} hotelId={hotelId} grupo={grupo} mes={mes.clave} />
      {empleados?.length ? (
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
          Todavía no hay empleados activos en este grupo. Primero dalos de alta en{' '}
          <Link href="/admin/usuarios" className="font-semibold text-acento underline">Usuarios</Link>
          {' '}(con su ID, grupo y correo) y después volvé acá para cargar sus turnos.
        </p>
      )}

      <details className="panel p-4">
        <summary className="cursor-pointer font-semibold">Códigos de turno de este hotel</summary>
        <ul className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {(codigos || []).map((c) => (
            <li key={c.codigo}>
              <span className="inline-block min-w-10 font-bold">{c.codigo}</span>
              {c.descripcion}
              {rangoTexto(c) ? <span className="text-suave"> · {rangoTexto(c)}</span> : null}
            </li>
          ))}
        </ul>
      </details>
    </div>
  )
}
