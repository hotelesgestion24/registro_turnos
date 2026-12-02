// Supabase devuelve como máximo 1000 filas por consulta. Para meses con muchos turnos
// (por ejemplo 40 personas × 31 días) hay que pedir las filas por tandas.
// `armar` debe devolver una consulta nueva cada vez que se la llama.
export async function traerTodo(armar) {
  const filas = []
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await armar().range(desde, desde + 999)
    if (error) throw new Error(error.message)
    filas.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  return filas
}

// IDs de las personas asignadas a un hotel.
// Devuelve null si la tabla todavía no existe (parche 03 sin ejecutar): en ese caso
// las pantallas siguen funcionando y no filtran por hotel.
export async function idsAsignados(supabase, hotelId) {
  const { data, error } = await supabase.from('empleado_hoteles').select('empleado_id').eq('hotel_id', hotelId)
  if (error) return null
  return (data || []).map((r) => r.empleado_id)
}
