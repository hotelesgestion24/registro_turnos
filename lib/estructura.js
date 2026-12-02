// Horas y días trabajados por empleado a partir de los turnos de un período.
// turnos: [{ hotel_id, empleado_id, codigo }]  ·  codigos: [{ hotel_id, codigo, horas }]
// Devuelve { horas: { [empleado]: { [hotel]: horas } }, dias: { [empleado]: cantidad } }
export function calcularHoras(turnos, codigos) {
  const horasDe = {}
  ;(codigos || []).forEach((c) => {
    horasDe[`${c.hotel_id}|${c.codigo}`] = Number(c.horas) || 0
  })
  const horas = {}
  const dias = {}
  ;(turnos || []).forEach((t) => {
    if (!t.codigo) return
    const h = horasDe[`${t.hotel_id}|${t.codigo}`] || 0
    if (h <= 0) return
    if (!horas[t.empleado_id]) horas[t.empleado_id] = {}
    horas[t.empleado_id][t.hotel_id] = (horas[t.empleado_id][t.hotel_id] || 0) + h
    dias[t.empleado_id] = (dias[t.empleado_id] || 0) + 1
  })
  return { horas, dias }
}

export const totalHoras = (porHotel) => Object.values(porHotel || {}).reduce((s, n) => s + n, 0)

// Funciones que se pueden elegir en Estructura. Internamente el grupo "Mucama" se muestra como "Housekeeping".
export const FUNCIONES = [
  ['Conserje', 'Conserje'],
  ['Mucama', 'Housekeeping'],
  ['Mucama+C', 'Housekeeping y conserje'],
]

export function valorFuncion(p) {
  if (p.grupo === 'Mucama') return p.tambien_conserje ? 'Mucama+C' : 'Mucama'
  return p.grupo || ''
}

export function funcionTexto(p) {
  if (p.grupo === 'Mucama' && p.tambien_conserje) return 'Housekeeping y conserje'
  return p.grupo || '–'
}

// Formato de horas para mostrar (15 → "15", 7.5 → "7,5")
export const fmtHoras = (n) => (Number(n) || 0).toLocaleString('es-AR', { maximumFractionDigits: 1 })
