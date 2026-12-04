import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { requirePerfil } from '@/lib/auth'
import { diaSemana, fechaCorta, hoy, mapaCodigos, parseMes, rangoTexto, fechaDia } from '@/lib/turnos'
import { novedadPara } from '@/lib/cambios'
import CodigoChip from '@/components/CodigoChip'

export const metadata = { title: 'Mis turnos' }

export default async function MisTurnos({ searchParams }) {
  const perfil = await requirePerfil()
  const supabase = createClient()
  const mes = parseMes(searchParams?.mes)
  const hoyStr = hoy()

  const [{ data: turnos }, { data: proximos }, { data: codigos }, { data: hoteles }, { data: novedades }] = await Promise.all([
    supabase.from('v_turnos').select('hotel_id,fecha,codigo,cambiado').eq('empleado_id', perfil.id).gte('fecha', mes.desde).lte('fecha', mes.hasta),
    supabase.from('v_turnos').select('hotel_id,fecha,codigo,cambiado').eq('empleado_id', perfil.id).gte('fecha', hoyStr).not('codigo', 'is', null).order('fecha').limit(20),
    supabase.from('codigos_turno').select('*'),
    supabase.from('hoteles').select('*'),
    supabase.from('v_cambios').select('*').eq('estado', 'aceptada').order('resuelto_en', { ascending: false }).limit(5),
  ])

  const info = mapaCodigos(codigos)
  const hotel = Object.fromEntries((hoteles || []).map((h) => [h.id, h.nombre]))
  const infoDe = (t) => info[`${t.hotel_id}|${t.codigo}`]
  const porFecha = {}
  ;(turnos || []).forEach((t) => {
    if (!t.codigo) return
    ;(porFecha[t.fecha] ||= []).push(t)
  })

  const proximo = (proximos || []).find((t) => Number(infoDe(t)?.horas) > 0)
  const primerDia = (diaSemana(mes.desde) + 6) % 7 // semana desde el lunes
  const celdas = [...Array(primerDia).fill(null), ...Array.from({ length: mes.dias }, (_, i) => i + 1)]

  return (
    <div className="space-y-8">
      <section aria-labelledby="proximo">
        <h1 id="proximo" className="text-sm font-medium text-suave">Tu próximo turno</h1>
        {proximo ? (
          <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-2">
            <p className="text-3xl font-bold tracking-tight md:text-4xl">
              {proximo.fecha === hoyStr ? 'Hoy' : fechaCorta(proximo.fecha)}
            </p>
            <p className="text-xl font-semibold">{rangoTexto(infoDe(proximo))}</p>
            <p className="text-suave">
              {infoDe(proximo)?.descripcion} · {hotel[proximo.hotel_id]}
            </p>
            <CodigoChip codigo={proximo.codigo} info={infoDe(proximo)} cambiado={proximo.cambiado} />
          </div>
        ) : (
          <p className="mt-2 text-lg">No tenés turnos cargados de aquí en adelante.</p>
        )}
      </section>

      <section aria-labelledby="mes">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="mes" className="text-xl font-bold capitalize">{mes.titulo}</h2>
          <div className="flex gap-2">
            <Link href={`/mis-turnos?mes=${mes.ant}`} className="btn-sec" aria-label="Mes anterior">←</Link>
            <Link href={`/mis-turnos?mes=${mes.sig}`} className="btn-sec" aria-label="Mes siguiente">→</Link>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-suave">
          {['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'].map((d) => (
            <div key={d} className="py-1">{d}</div>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {celdas.map((d, i) => {
            if (d === null) return <div key={`v${i}`} />
            const fecha = fechaDia(mes.clave, d)
            const lista = porFecha[fecha] || []
            return (
              <div
                key={fecha}
                className={`min-h-[4.25rem] rounded-md border bg-white p-1 md:min-h-[5.5rem] md:p-2 ${
                  fecha === hoyStr ? 'border-acento ring-1 ring-acento' : 'border-linea'
                }`}
              >
                <p className="text-[11px] font-medium text-suave md:text-xs">{d}</p>
                <div className="mt-0.5 flex flex-col items-start gap-0.5">
                  {lista.map((t) => (
                    <div key={t.hotel_id} className="w-full">
                      <CodigoChip codigo={t.codigo} info={infoDe(t)} cambiado={t.cambiado} />
                      <p className="hidden text-[11px] leading-tight text-suave md:block">
                        {rangoTexto(infoDe(t))}
                        {lista.length > 1 || rangoTexto(infoDe(t)) ? ` · ${hotel[t.hotel_id]}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
        <p className="mt-3 text-sm text-suave">
          Los turnos con borde grueso y asterisco (*) fueron modificados por un cambio aceptado.
        </p>
      </section>

      <section aria-labelledby="novedades">
        <h2 id="novedades" className="mb-2 text-xl font-bold">Últimas asignaciones por cambios</h2>
        {novedades?.length ? (
          <ul className="space-y-2">
            {novedades.map((c) => (
              <li key={c.id} className="panel p-3 text-sm">{novedadPara(c, perfil.id)}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-suave">Todavía no hay cambios aceptados. Podés pedir uno en la sección Solicitudes.</p>
        )}
      </section>
    </div>
  )
}
