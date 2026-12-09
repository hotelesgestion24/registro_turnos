'use server'
import { revalidatePath } from 'next/cache'
import { adminClient } from '@/lib/supabase/admin'
import { requireAdmin } from '@/lib/auth'
import { CLAVE_MIN, claveSupabase } from '@/lib/clave'

function leer(fd) {
  const rol = fd.get('rol') === 'admin' ? 'admin' : 'empleado'
  const grupoTxt = String(fd.get('grupo') || '')
  const legajoTxt = String(fd.get('legajo') || '').trim()
  return {
    email: String(fd.get('email') || '').trim().toLowerCase(),
    apellido_nombre: String(fd.get('apellido_nombre') || '').trim(),
    alias: String(fd.get('alias') || '').trim() || null,
    legajo: legajoTxt ? Number(legajoTxt) : null,
    rol,
    // El grupo se guarda también para administradores (ej.: quien además cubre turnos de conserje)
    grupo: ['Conserje', 'Mucama'].includes(grupoTxt) ? grupoTxt : null,
    // Solo tiene sentido para housekeeping
    tambien_conserje: grupoTxt === 'Mucama' && fd.get('tambien_conserje') === 'on',
    color: /^#[0-9a-fA-F]{6}$/.test(String(fd.get('color'))) ? String(fd.get('color')) : '#9CA3AF',
    // Hoteles donde trabaja (se guardan aparte, en empleado_hoteles)
    hoteles: fd.getAll('hoteles').map(Number).filter((n) => Number.isInteger(n) && n > 0),
  }
}

// Reemplaza los hoteles asignados a una persona
async function guardarHoteles(admin, empleadoId, hoteles) {
  const { error } = await admin.from('empleado_hoteles').delete().eq('empleado_id', empleadoId)
  if (error) return error
  if (!hoteles.length) return null
  const { error: e2 } = await admin.from('empleado_hoteles').insert(hoteles.map((hotel_id) => ({ empleado_id: empleadoId, hotel_id })))
  return e2 || null
}

function validar(d) {
  if (!d.email || !d.apellido_nombre) return 'Completá el correo y el apellido y nombre.'
  if (d.rol === 'empleado' && !d.grupo) return 'Elegí el grupo del empleado (conserje o housekeeping).'
  if (d.rol === 'empleado' && (!d.legajo || d.legajo < 1)) return 'Indicá el ID del empleado (un número).'
  if ((d.rol === 'empleado' || d.grupo) && !d.hoteles.length) return 'Elegí al menos un hotel donde trabaja.'
  return null
}

function refrescar() {
  revalidatePath('/admin/usuarios')
  revalidatePath('/admin/estructura')
  revalidatePath('/admin/turnos')
}

function traducir(msg = '') {
  if (/already|registered|exists/i.test(msg)) return 'Ya existe un usuario con ese correo.'
  if (/password/i.test(msg)) return `La contraseña no es válida (mínimo ${CLAVE_MIN} caracteres).`
  return msg || 'No se pudo completar la operación.'
}

export async function crearUsuario(prev, fd) {
  try {
    await requireAdmin()
    const { hoteles, ...d } = leer(fd)
    const password = String(fd.get('password') || '')
    const falta = validar({ ...d, hoteles })
    if (falta) return { ok: false, mensaje: falta }
    if (password.length < CLAVE_MIN) return { ok: false, mensaje: `La contraseña inicial debe tener al menos ${CLAVE_MIN} caracteres.` }

    const admin = adminClient()
    const { data, error } = await admin.auth.admin.createUser({ email: d.email, password: claveSupabase(password), email_confirm: true })
    if (error) return { ok: false, mensaje: traducir(error.message) }

    const { error: e2 } = await admin.from('perfiles').insert({ id: data.user.id, ...d })
    if (e2) {
      await admin.auth.admin.deleteUser(data.user.id)
      return { ok: false, mensaje: e2.code === '23505' ? 'Ya hay otro empleado con ese ID.' : 'No se pudo crear el perfil.' }
    }
    const eh = await guardarHoteles(admin, data.user.id, hoteles)
    if (eh) {
      await admin.auth.admin.deleteUser(data.user.id)
      return { ok: false, mensaje: 'No se pudieron guardar los hoteles. ¿Ejecutaste el parche 03 en Supabase?' }
    }
    refrescar()
    return { ok: true, mensaje: 'Usuario creado. Pasale el correo y la contraseña inicial.' }
  } catch (e) {
    return { ok: false, mensaje: e.message }
  }
}

export async function actualizarUsuario(prev, fd) {
  try {
    const yo = await requireAdmin()
    const id = String(fd.get('id') || '')
    const { hoteles, ...d } = leer(fd)
    const activo = fd.get('activo') === 'on'
    const password = String(fd.get('password') || '')
    const falta = validar({ ...d, hoteles })
    if (falta) return { ok: false, mensaje: falta }
    if (id === yo.id && (d.rol !== 'admin' || !activo)) {
      return { ok: false, mensaje: 'No podés quitarte el rol de administrador ni desactivar tu propio usuario.' }
    }
    if (password && password.length < CLAVE_MIN) return { ok: false, mensaje: `La contraseña nueva debe tener al menos ${CLAVE_MIN} caracteres.` }

    const admin = adminClient()
    if (d.legajo) {
      const { data: otro } = await admin.from('perfiles').select('id').eq('legajo', d.legajo).neq('id', id).maybeSingle()
      if (otro) return { ok: false, mensaje: 'Ya hay otro empleado con ese ID.' }
    }

    // Primero el acceso (correo, contraseña, bloqueo) y después el perfil, para no dejarlos desparejos
    const cambiosAuth = { email: d.email, email_confirm: true, ban_duration: activo ? 'none' : '87600h' }
    if (password) cambiosAuth.password = claveSupabase(password)
    const { error: e2 } = await admin.auth.admin.updateUserById(id, cambiosAuth)
    if (e2) return { ok: false, mensaje: traducir(e2.message) }

    const { error } = await admin.from('perfiles').update({ ...d, activo }).eq('id', id)
    if (error) return { ok: false, mensaje: 'No se pudo guardar el perfil.' }

    const eh = await guardarHoteles(admin, id, hoteles)
    if (eh) return { ok: false, mensaje: 'Se guardó el perfil, pero no los hoteles. ¿Ejecutaste el parche 03 en Supabase?' }

    refrescar()
    return { ok: true, mensaje: 'Cambios guardados.' }
  } catch (e) {
    return { ok: false, mensaje: e.message }
  }
}
