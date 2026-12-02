'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { requireAdmin } from '@/lib/auth'

const CODIGO = /^[A-Za-z0-9]{1,6}$/
const GRUPOS = ['Conserje', 'Mucama', 'Ambos']
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/

// Lee y valida los datos de un turno (descripción, grupo, hora de entrada y horas)
function leerTurno(fd, sufijo) {
  const descripcion = String(fd.get(`desc_${sufijo}`) || '').trim()
  const grupo = String(fd.get(`grupo_${sufijo}`) || '')
  const desde = String(fd.get(`desde_${sufijo}`) || '').slice(0, 5)
  const horas = Number(String(fd.get(`horas_${sufijo}`) || '0').replace(',', '.'))
  return { descripcion, grupo, desde, horas }
}

function validar(t, nombre) {
  if (!t.descripcion) return `${nombre}: falta la descripción.`
  if (!GRUPOS.includes(t.grupo)) return `${nombre}: elegí el grupo.`
  if (!Number.isFinite(t.horas) || t.horas < 0 || t.horas > 24) return `${nombre}: las horas deben estar entre 0 y 24.`
  if (t.horas > 0 && !HORA.test(t.desde)) return `${nombre}: indicá la hora de entrada.`
  return null
}

export async function guardarConfiguracion(prev, fd) {
  try {
    await requireAdmin()
    const hotel_id = Number(fd.get('hotel_id'))
    if (!hotel_id) return { ok: false, mensaje: 'Falta elegir el hotel.' }
    const supabase = createClient()

    const existentes = String(fd.get('codigos') || '').split(',').filter((c) => CODIGO.test(c))
    let modificados = 0
    let borrados = 0
    let nuevos = 0

    for (const codigo of existentes) {
      if (fd.get(`borrar_${codigo}`) === 'on') {
        const { error } = await supabase.from('codigos_turno').delete().eq('hotel_id', hotel_id).eq('codigo', codigo)
        if (error) {
          return {
            ok: false,
            mensaje: /foreign key|violates/i.test(error.message)
              ? `El turno ${codigo} ya está usado en turnos cargados y no se puede borrar. Podés cambiarle la descripción o el horario.`
              : `No se pudo borrar ${codigo}.`,
          }
        }
        borrados += 1
        continue
      }
      const t = leerTurno(fd, codigo)
      const falta = validar(t, codigo)
      if (falta) return { ok: false, mensaje: falta }
      const { error } = await supabase
        .from('codigos_turno')
        .update({ descripcion: t.descripcion, grupo: t.grupo, desde: t.horas > 0 ? t.desde : null, horas: t.horas })
        .eq('hotel_id', hotel_id)
        .eq('codigo', codigo)
      if (error) return { ok: false, mensaje: `No se pudo guardar ${codigo}.` }
      modificados += 1
    }

    // Filas nuevas (hasta 5 por vez)
    for (let i = 1; i <= 5; i++) {
      const codigo = String(fd.get(`n${i}_codigo`) || '').trim().toUpperCase()
      if (!codigo) continue
      if (!CODIGO.test(codigo)) return { ok: false, mensaje: `Código nuevo "${codigo}": usá hasta 6 letras o números, sin espacios.` }
      if (existentes.includes(codigo)) return { ok: false, mensaje: `El código ${codigo} ya existe en este hotel.` }
      const t = leerTurno(fd, `n${i}`)
      const falta = validar(t, codigo)
      if (falta) return { ok: false, mensaje: falta }
      const { error } = await supabase
        .from('codigos_turno')
        .insert({ hotel_id, codigo, descripcion: t.descripcion, grupo: t.grupo, desde: t.horas > 0 ? t.desde : null, horas: t.horas })
      if (error) {
        return {
          ok: false,
          mensaje: /duplicate|unique/i.test(error.message) ? `El código ${codigo} ya existe en este hotel (puede estar en otro grupo).` : `No se pudo crear ${codigo}.`,
        }
      }
      nuevos += 1
    }

    revalidatePath('/admin/configuracion')
    revalidatePath('/admin/turnos')
    revalidatePath('/admin/resumen')
    revalidatePath('/admin/estructura')

    const partes = []
    if (modificados) partes.push(`${modificados} revisados`)
    if (nuevos) partes.push(`${nuevos} nuevos`)
    if (borrados) partes.push(`${borrados} borrados`)
    return { ok: true, mensaje: partes.length ? `Configuración guardada (${partes.join(', ')}).` : 'No había cambios para guardar.' }
  } catch (e) {
    return { ok: false, mensaje: e.message || 'No se pudo guardar.' }
  }
}
