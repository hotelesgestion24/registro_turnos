import { createClient } from '@/lib/supabase/server'
import FormAction, { Enviar } from '@/components/FormAction'
import Filtros from '@/components/Filtros'
import { rangoTexto } from '@/lib/turnos'
import { guardarConfiguracion } from './actions'

export const metadata = { title: 'Configuración' }

const GRUPOS = [
  ['Conserje', 'Conserje'],
  ['Mucama', 'Housekeeping'],
  ['Ambos', 'Ambos'],
]

export default async function Configuracion({ searchParams }) {
  const supabase = createClient()
  const { data: hoteles } = await supabase.from('hoteles').select('*').order('id')
  const hotelId = Number(searchParams?.hotel) || hoteles?.[0]?.id
  const grupo = searchParams?.grupo === 'Mucama' ? 'Mucama' : 'Conserje'
  const hotel = (hoteles || []).find((h) => h.id === hotelId)

  // Turnos propios del grupo y los compartidos ("Ambos"), igual que se ven en la carga de turnos
  const { data: codigos } = await supabase
    .from('codigos_turno')
    .select('*')
    .eq('hotel_id', hotelId)
    .in('grupo', [grupo, 'Ambos'])
    .order('horas', { ascending: false })
    .order('codigo')
  const lista = codigos || []

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Configuración de turnos</h1>
      <p className="text-sm text-suave">
        Elegí hotel y grupo para ver sus turnos. Lo que figure acá es lo que aparece en <strong>Turnos</strong> cuando se
        selecciona ese hotel y ese grupo. El código no se puede cambiar una vez creado; para otro código, creá uno nuevo.
      </p>

      <Filtros hoteles={hoteles || []} hotelId={hotelId} grupo={grupo} sinMes />

      <FormAction action={guardarConfiguracion}>
        <input type="hidden" name="hotel_id" value={hotelId || ''} />
        <input type="hidden" name="codigos" value={lista.map((c) => c.codigo).join(',')} />

        <div className="overflow-auto rounded-lg border border-linea bg-white">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <thead>
              <tr className="text-left">
                {['Código', 'Descripción', 'Grupo', 'Desde', 'Horas', 'Horario', 'Borrar'].map((t) => (
                  <th key={t} className="border-b border-linea bg-white px-3 py-2">{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lista.map((c) => (
                <tr key={c.codigo}>
                  <th className="border-b border-linea px-3 py-2 text-left font-bold">{c.codigo}</th>
                  <td className="border-b border-linea px-3 py-2">
                    <input name={`desc_${c.codigo}`} defaultValue={c.descripcion} aria-label={`${c.codigo}: descripción`} className="campo min-w-[14rem] py-1.5" />
                  </td>
                  <td className="border-b border-linea px-3 py-2">
                    <select name={`grupo_${c.codigo}`} defaultValue={c.grupo} aria-label={`${c.codigo}: grupo`} className="campo py-1.5">
                      {GRUPOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                    </select>
                  </td>
                  <td className="border-b border-linea px-3 py-2">
                    <input type="time" name={`desde_${c.codigo}`} defaultValue={c.desde ? c.desde.slice(0, 5) : ''} aria-label={`${c.codigo}: hora de entrada`} className="campo py-1.5" />
                  </td>
                  <td className="border-b border-linea px-3 py-2">
                    <input type="number" step="0.5" min="0" max="24" name={`horas_${c.codigo}`} defaultValue={Number(c.horas)} aria-label={`${c.codigo}: horas`} className="campo w-20 py-1.5" />
                  </td>
                  <td className="border-b border-linea px-3 py-2 tabular-nums text-suave">{rangoTexto(c) || '–'}</td>
                  <td className="border-b border-linea px-3 py-2 text-center">
                    <input type="checkbox" name={`borrar_${c.codigo}`} aria-label={`Borrar ${c.codigo}`} className="h-5 w-5" />
                  </td>
                </tr>
              ))}
              {!lista.length ? (
                <tr>
                  <td colSpan={7} className="px-3 py-4 text-suave">Este hotel no tiene turnos cargados para este grupo.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <details className="panel mt-4 p-4" open={!lista.length}>
          <summary className="cursor-pointer font-semibold">Agregar turnos nuevos a {hotel?.nombre}</summary>
          <div className="mt-3 overflow-auto">
            <table className="w-full border-separate border-spacing-0 text-sm">
              <thead>
                <tr className="text-left">
                  {['Código', 'Descripción', 'Grupo', 'Desde', 'Horas'].map((t) => (
                    <th key={t} className="px-3 py-1">{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[1, 2, 3].map((i) => (
                  <tr key={i}>
                    <td className="px-3 py-1"><input name={`n${i}_codigo`} maxLength={6} aria-label={`Código nuevo ${i}`} className="campo w-24 py-1.5 uppercase" /></td>
                    <td className="px-3 py-1"><input name={`desc_n${i}`} aria-label={`Descripción nueva ${i}`} className="campo min-w-[14rem] py-1.5" /></td>
                    <td className="px-3 py-1">
                      <select name={`grupo_n${i}`} defaultValue={grupo} aria-label={`Grupo nuevo ${i}`} className="campo py-1.5">
                        {GRUPOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                      </select>
                    </td>
                    <td className="px-3 py-1"><input type="time" name={`desde_n${i}`} aria-label={`Desde nuevo ${i}`} className="campo py-1.5" /></td>
                    <td className="px-3 py-1"><input type="number" step="0.5" min="0" max="24" name={`horas_n${i}`} defaultValue="8" aria-label={`Horas nuevo ${i}`} className="campo w-20 py-1.5" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Enviar>Guardar configuración</Enviar>
          <p className="text-sm text-suave">
            «Ambos» = turno que usan conserjes y housekeeping (por ejemplo Franco o Vacaciones). Un turno con 0 horas no
            necesita hora de entrada. Un turno que ya se usó en la carga no se puede borrar.
          </p>
        </div>
      </FormAction>
    </div>
  )
}
