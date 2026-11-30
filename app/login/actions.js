'use server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { claveSupabase } from '@/lib/clave'

export async function login(prev, formData) {
  const email = String(formData.get('email') || '').trim().toLowerCase()
  const password = String(formData.get('password') || '')
  if (!email || !password) return { ok: false, mensaje: 'Ingresá tu correo y tu contraseña.' }

  const supabase = createClient()
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: claveSupabase(password) })

  if (error) {
    const msg = error.message || ''
    if (/invalid login credentials/i.test(msg)) return { ok: false, mensaje: 'Correo o contraseña incorrectos.' }
    if (/not confirmed/i.test(msg)) return { ok: false, mensaje: 'El correo todavía no está confirmado en Supabase.' }
    return { ok: false, mensaje: `No se pudo ingresar: ${msg}` }
  }

  const { data: perfil, error: errPerfil } = await supabase
    .from('perfiles').select('id,activo').eq('id', data.user.id).maybeSingle()
  if (errPerfil) {
    await supabase.auth.signOut()
    return { ok: false, mensaje: `No se pudo leer el perfil: ${errPerfil.message}` }
  }
  if (!perfil || !perfil.activo) {
    await supabase.auth.signOut()
    return { ok: false, mensaje: 'Tu usuario existe pero no tiene un perfil activo. Pedile al administrador que lo revise.' }
  }
  redirect('/')
}

export async function logout() {
  const supabase = createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
