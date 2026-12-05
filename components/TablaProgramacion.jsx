import { DIAS_SEMANA, diaSemana, estiloCodigo, fechaDia } from '@/lib/turnos'
import { fmtHoras } from '@/lib/estructura'

// Programación del mes de solo lectura: una fila por persona, una columna por día.
// Se usa en el reporte impreso y en la vista "Todos" (varios hoteles y grupos a la vez).
export default function TablaProgramacion({ empleados, dias, mesClave, base, marcados, infoCod, className = '' }) {
  const marcadosSet = new Set(marcados)
  const horasDe = (e) =>
    dias.reduce((s, d) => {
      const cod = base[`${e.id}|${fechaDia(mesClave, d)}`]
      return s + (cod ? Number(infoCod[cod]?.horas) || 0 : 0)
    }, 0)

  return (
    <div className={`overflow-x-auto rounded-lg border border-linea bg-white print:overflow-visible print:rounded-none print:border-0 ${className}`}>
      <table className="w-full border-collapse text-xs leading-tight print:text-[8px]">
        <thead>
          <tr>
            <th className="sticky left-0 border border-linea bg-papel px-2 py-1 text-left print:static print:px-1 print:py-0.5">Empleado</th>
            {dias.map((d) => {
              const f = fechaDia(mesClave, d)
              const dom = diaSemana(f) === 0
              return (
                <th key={d} className={`min-w-[1.75rem] border border-linea px-0 py-1 text-center print:min-w-0 print:py-0.5 ${dom ? 'bg-rose-100' : 'bg-papel'}`}>
                  <span className="block font-bold">{d}</span>
                  <span className="block font-normal text-suave">{DIAS_SEMANA[diaSemana(f)].slice(0, 1)}</span>
                </th>
              )
            })}
            <th className="border border-linea bg-papel px-2 py-1 text-right print:px-1 print:py-0.5">Hs</th>
          </tr>
        </thead>
        <tbody>
          {empleados.map((e) => (
            <tr key={e.id}>
              <th className="sticky left-0 whitespace-nowrap border border-linea bg-white px-2 py-1 text-left font-medium print:static print:px-1 print:py-0.5">
                {e.legajo ? `${e.legajo} · ` : ''}{e.alias || e.apellido_nombre}
              </th>
              {dias.map((d) => {
                const f = fechaDia(mesClave, d)
                const cod = base[`${e.id}|${f}`]
                const cambiado = marcadosSet.has(`${e.id}|${f}`)
                return (
                  <td
                    key={d}
                    style={cod ? estiloCodigo(infoCod[cod], cod) : undefined}
                    className={`border border-linea px-0 py-1 text-center font-semibold print:py-0.5 ${cambiado ? 'outline outline-2 -outline-offset-2 outline-black' : ''}`}
                  >
                    {cod || ''}{cambiado ? '*' : ''}
                  </td>
                )
              })}
              <td className="border border-linea px-2 py-1 text-right font-bold tabular-nums print:px-1 print:py-0.5">{fmtHoras(horasDe(e))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
