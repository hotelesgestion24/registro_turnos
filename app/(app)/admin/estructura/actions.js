'use server'
import { revalidatePath } from 'next/cache'
import { adminClient } from '@/lib/supabase/admin'
import { requireAdmin } from '@/lib/auth'

const FUNCIONES_OK = ['Conserje', 'Mucama', 'Mucama+C']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Guarda, para las personas que se ven en pantalla, su función, si están activas y en qué hoteles trabajan.
export async function guardarEstructura(prev, fd) {
  try {
    await requireAdmin()
    const ids = String(fd.get('ids') || '').split(',').filter((x) => UUID.test(x))
    if (!ids.length) return { ok: false, mensaje: 'No hay empleados para guardar.' }
    const conHoteles = fd.get('conHoteles') === '1'

    const admin = adminClient()
    const [{ data: hoteles }, { data: perfiles }, { data: asig }] = await Promise.all([
      admin.from('hoteles').select('id'),
      admin.from('perfiles').select('id,activo,grupo,tambien_conserje').in('id', ids),
      conHoteles ? admin.from('empleado_hoteles').select('empleado_id,hotel_id').in('empleado_id', ids) : Promise.resolve({ data: [] }),
    ])
    const hotelIds = (hoteles || []).map((h) => h.id)
    const actual = Object.fromEntries((perfiles || []).map((p) => [p.id, p.activo]))
    const perfilDe = Object.fromEntries((perfiles || []).map((p) => [p.id, p]))
    const tiene = {}
    ;(asig || []).forEach((a) => {
      ;(tiene[a.empleado_id] ||= []).push(a.hotel_id)
    })

    let modificados = 0
    let sinHotel = 0
    for (const id of ids) {
      if (!(id in actual)) continue
      let cambio = false
      const activo = fd.get(`activo_${id}`) === 'on'

      if (activo !== actual[id]) {
        // Primero el acceso (bloqueo) y después el perfil, igual que en Usuarios
        const { error: e1 } = await admin.auth.admin.updateUserById(id, { ban_duration: activo ? 'none' : '87600h' })
        if (e1) return { ok: false, mensaje: 'No se pudo cambiar el acceso de una persona. No se guardó nada más.' }
        const { error: e2 } = await admin.from('perfiles').update({ activo }).eq('id', id)
        if (e2) return { ok: false, mensaje: 'No se pudo guardar el estado de una persona.' }
        cambio = true
      }

      // Función: Conserje, Housekeeping o Housekeeping y conserje
      const fun = String(fd.get(`funcion_${id}`) || '')
      if (FUNCIONES_OK.includes(fun)) {
        const grupo = fun === 'Conserje' ? 'Conserje' : 'Mucama'
        const tambien = fun === 'Mucama+C'
        const p0 = perfilDe[id]
        if (p0.grupo !== grupo || !!p0.tambien_conserje !== tambien) {
          const { error: e5 } = await admin.from('perfiles').update({ grupo, tambien_conserje: tambien }).eq('id', id)
          if (e5) return { ok: false, mensaje: `No se pudo guardar la función de una persona (${e5.message}).` }
          cambio = true
        }
      }

      if (conHoteles) {
        const quiere = hotelIds.filter((h) => fd.get(`hotel_${id}_${h}`) === 'on')
        const actualesH = tiene[id] || []
        const igual = quiere.length === actualesH.length && quiere.every((h) => actualesH.includes(h))
        if (!igual) {
          const { error: e3 } = await admin.from('empleado_hoteles').delete().eq('empleado_id', id)
          if (e3) return { ok: false, mensaje: `No se pudieron guardar los hoteles (${e3.message}). Ejecutá el parche 06 en Supabase.` }
          if (quiere.length) {
            const { error: e4 } = await admin.from('empleado_hoteles').insert(quiere.map((hotel_id) => ({ empleado_id: id, hotel_id })))
            if (e4) return { ok: false, mensaje: `No se pudieron guardar los hoteles (${e4.message}). Ejecutá el parche 06 en Supabase.` }
          }
          cambio = true
        }
        if (activo && !quiere.length) sinHotel += 1
      }
      if (cambio) modificados += 1
    }

    revalidatePath('/admin/estructura')
    revalidatePath('/admin/usuarios')
    revalidatePath('/admin/turnos')
    revalidatePath('/admin/resumen')
    revalidatePath('/mis-turnos')

    let mensaje = modificados ? `Se guardaron los cambios de ${modificados} ${modificados === 1 ? 'persona' : 'personas'}.` : 'No había cambios para guardar.'
    if (sinHotel) mensaje += ` Hay ${sinHotel} ${sinHotel === 1 ? 'persona activa' : 'personas activas'} sin hotel: no aparecen en la carga de turnos.`
    return { ok: true, mensaje }
  } catch (e) {
    return { ok: false, mensaje: e.message || 'No se pudo guardar.' }
  }
}
