'use server'
import { createClient } from '@/lib/supabase/server'
import { CLAVE_MIN, claveSupabase } from '@/lib/clave'

export async function cambiarPassword(prev, fd) {
  const nueva = String(fd.get('nueva') || '')
  const repetir = String(fd.get('repetir') || '')
  if (nueva.length < CLAVE_MIN) return { ok: false, mensaje: `La contraseña debe tener al menos ${CLAVE_MIN} caracteres.` }
  if (nueva !== repetir) return { ok: false, mensaje: 'Las contraseñas no coinciden.' }
  const supabase = createClient()
  const { error } = await supabase.auth.updateUser({ password: claveSupabase(nueva) })
  if (error) return { ok: false, mensaje: 'No se pudo cambiar la contraseña. Intentá de nuevo.' }
  return { ok: true, mensaje: 'Contraseña actualizada.' }
}
