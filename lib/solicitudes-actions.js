'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { adminClient } from '@/lib/supabase/admin'
import { getPerfil } from '@/lib/auth'
import { MOTIVOS } from '@/lib/cambios'
import { fechaCorta } from '@/lib/turnos'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const FECHA = /^\d{4}-\d{2}-\d{2}$/

function refrescar() {
  revalidatePath('/cambios')
  revalidatePath('/admin/cambios')
  revalidatePath('/mis-turnos')
  revalidatePath('/admin/turnos')
  revalidatePath('/admin/resumen')
}

// Crea una solicitud o un aviso con uno o más destinatarios
export async function crearSolicitudNueva(prev, fd) {
  try {
    const perfil = await getPerfil()
    if (!perfil) return { ok: false, mensaje: 'Tu sesión venció. Ingresá de nuevo.' }
    const esAdmin = perfil.rol === 'admin'

    const clase = fd.get('clase') === 'aviso' ? 'aviso' : 'solicitud'
    const m = MOTIVOS[String(fd.get('motivo_tipo') || '')]
    if (!m || m.clase !== clase) return { ok: false, mensaje: 'Elegí el motivo.' }
    if (!esAdmin && m.origen !== 'empleado') return { ok: false, mensaje: 'Ese motivo solo lo carga la administración.' }

    const remitenteForm = String(fd.get('remitente') || '')
    const remitente_id = esAdmin && UUID.test(remitenteForm) ? remitenteForm : perfil.id
    const solicitante_id = esAdmin ? String(fd.get('responsable') || '') : perfil.id
    if (!UUID.test(solicitante_id)) return { ok: false, mensaje: 'Elegí el responsable del turno original.' }

    const destinatarios = [...new Set(fd.getAll('destinatario').map(String).filter((x) => UUID.test(x) && x !== remitente_id))]
    if (!destinatarios.length) return { ok: false, mensaje: 'Elegí al menos un destinatario (distinto del remitente).' }

    const hotel_id = Number(fd.get('hotel_id'))
    const fecha_origen = String(fd.get('fecha_origen') || '')
    const turno_origen = String(fd.get('codigo_origen') || '')
    const reemplazante_id = String(fd.get('reemplazante') || '') || null
    const fecha_cambiado = String(fd.get('fecha_cambiado') || '') || null
    const turno_cambiado = String(fd.get('codigo_nuevo') || '') || null
    const comentarios = String(fd.get('comentarios') || '').trim().slice(0, 500) || null

    if (!hotel_id) return { ok: false, mensaje: 'Elegí el hotel.' }
    if (!FECHA.test(fecha_origen) || !turno_origen) return { ok: false, mensaje: 'Indicá la fecha y el código del turno original.' }
    if (fecha_cambiado && !FECHA.test(fecha_cambiado)) return { ok: false, mensaje: 'La fecha del turno nuevo no es válida.' }
    if (turno_cambiado && !fecha_cambiado) return { ok: false, mensaje: 'Indicá la fecha del turno nuevo.' }
    if (m.reemplazante && !reemplazante_id) return { ok: false, mensaje: 'Para una permutación elegí el reemplazante a permutar.' }
    if (m.nuevo && (!fecha_cambiado || !turno_cambiado)) return { ok: false, mensaje: 'Indicá la fecha y el código del turno nuevo.' }
    if (reemplazante_id && reemplazante_id === solicitante_id) return { ok: false, mensaje: 'El reemplazante debe ser otra persona.' }

    const admin = adminClient()
    const ids = [...new Set([solicitante_id, remitente_id, reemplazante_id, ...destinatarios].filter(Boolean))]
    const { data: ps } = await admin.from('perfiles').select('id,activo,rol,grupo,tambien_conserje,apellido_nombre').in('id', ids)
    const P = Object.fromEntries((ps || []).map((p) => [p.id, p]))
    if (ids.some((id) => !P[id]?.activo)) return { ok: false, mensaje: 'Alguna de las personas elegidas no existe o está inactiva.' }

    const resp = P[solicitante_id]
    if (!resp.grupo) return { ok: false, mensaje: 'El responsable del turno original debe ser una persona asignada como conserje o housekeeping.' }
    if (!esAdmin) {
      // Destinatarios permitidos: la administración o las personas asignadas (conserje / housekeeping) a ese hotel
      const { data: asig, error: eAsig } = await admin.from('empleado_hoteles').select('empleado_id').eq('hotel_id', hotel_id).in('empleado_id', destinatarios)
      const delHotel = new Set((asig || []).map((a) => a.empleado_id))
      if (destinatarios.some((id) => P[id].rol !== 'admin' && !(P[id].grupo && (eAsig || delHotel.has(id))))) {
        return { ok: false, mensaje: 'Solo podés elegir como destinatario a la administración o a personas asignadas a ese hotel.' }
      }
    }
    if (reemplazante_id && (!P[reemplazante_id].grupo || P[reemplazante_id].grupo !== resp.grupo)) {
      return { ok: false, mensaje: 'El reemplazante debe ser una persona activa del mismo grupo.' }
    }

    // El turno original tiene que estar cargado ese día
    const { data: t } = await admin
      .from('v_turnos').select('codigo').eq('hotel_id', hotel_id).eq('empleado_id', solicitante_id).eq('fecha', fecha_origen).maybeSingle()
    if (!t?.codigo) return { ok: false, mensaje: `${resp.apellido_nombre} no tiene un turno cargado el ${fechaCorta(fecha_origen)} en ese hotel.` }
    if (t.codigo !== turno_origen) return { ok: false, mensaje: `El turno cargado ese día es ${t.codigo}, no ${turno_origen}.` }

    if (turno_cambiado) {
      const { data: c } = await admin.from('codigos_turno').select('codigo').eq('hotel_id', hotel_id).eq('codigo', turno_cambiado).maybeSingle()
      if (!c) return { ok: false, mensaje: 'Ese código de turno nuevo no existe en el hotel elegido.' }
    }

    const { data: nuevo, error } = await admin
      .from('cambios')
      .insert({
        modo: 'destinatarios', clase, motivo_tipo: String(fd.get('motivo_tipo')), tipo: m.tipo,
        estado: 'solicitada', hotel_id, solicitante_id, remitente_id,
        fecha_origen, turno_origen, reemplazante_id, fecha_cambiado, turno_cambiado, motivo: comentarios,
      })
      .select('id')
      .single()
    if (error) {
      const claro = /^(El|La|Falta|Sin)/.test(error.message)
      return { ok: false, mensaje: claro ? error.message : `No se pudo enviar. Revisá los datos e intentá de nuevo. (${error.message})` }
    }

    const { error: e2 } = await admin
      .from('cambio_destinatarios')
      .insert(destinatarios.map((destinatario_id) => ({ cambio_id: nuevo.id, destinatario_id })))
    if (e2) {
      await admin.from('cambios').delete().eq('id', nuevo.id)
      return { ok: false, mensaje: `No se pudieron registrar los destinatarios. (${e2.message})` }
    }

    refrescar()
    return {
      ok: true,
      mensaje: clase === 'aviso'
        ? 'Aviso enviado. Los destinatarios lo reciben como notificación y quedará "Notificado" cuando lo vean.'
        : 'Solicitud enviada. Queda pendiente hasta que los destinatarios la acepten o la rechacen.',
    }
  } catch (e) {
    return { ok: false, mensaje: e.message || 'No se pudo enviar.' }
  }
}

// El destinatario responde una solicitud: Aceptada o Rechazada, con observaciones
export async function responderSolicitud(prev, fd) {
  const respuesta = String(fd.get('respuesta') || '')
  if (!['aceptada', 'rechazada'].includes(respuesta)) return { ok: false, mensaje: 'Elegí Aceptada o Rechazada.' }
  const supabase = createClient()
  const { error } = await supabase.rpc('responder_solicitud', {
    p_cambio: Number(fd.get('id')),
    p_respuesta: respuesta,
    p_obs: String(fd.get('observaciones') || '').trim().slice(0, 300) || null,
  })
  if (error) {
    const claro = /^(La|Esta|Ya|Respuesta)/.test(error.message)
    return { ok: false, mensaje: claro ? error.message : 'No se pudo registrar tu respuesta.' }
  }
  refrescar()
  return { ok: true, mensaje: respuesta === 'aceptada' ? 'Respuesta registrada: Aceptada.' : 'Respuesta registrada: Rechazada.' }
}

// Confirmación de lectura de avisos (se registra al abrir la pantalla)
export async function marcarLeidos(ids) {
  const supabase = createClient()
  for (const id of (ids || []).slice(0, 50)) {
    await supabase.rpc('responder_solicitud', { p_cambio: Number(id), p_respuesta: 'leido', p_obs: null })
  }
  refrescar()
}

// El remitente puede retirar lo que mandó mientras nadie lo haya leído ni respondido
export async function retirarSolicitudNueva(prev, fd) {
  try {
    const perfil = await getPerfil()
    if (!perfil) return { ok: false, mensaje: 'Tu sesión venció.' }
    const id = Number(fd.get('id'))
    const admin = adminClient()
    const { data: c } = await admin.from('cambios').select('id,remitente_id,estado,modo').eq('id', id).maybeSingle()
    if (!c || c.remitente_id !== perfil.id || c.modo !== 'destinatarios' || c.estado !== 'solicitada') {
      return { ok: false, mensaje: 'No se puede retirar esta solicitud.' }
    }
    const { data: ds } = await admin.from('cambio_destinatarios').select('leido_en,respondido_en').eq('cambio_id', id)
    if ((ds || []).some((d) => d.leido_en || d.respondido_en)) {
      return { ok: false, mensaje: 'Ya fue leída o respondida: no se puede retirar.' }
    }
    const { error } = await admin.from('cambios').delete().eq('id', id)
    if (error) return { ok: false, mensaje: 'No se pudo retirar.' }
    refrescar()
    return { ok: true, mensaje: 'Retirada.' }
  } catch (e) {
    return { ok: false, mensaje: e.message || 'No se pudo retirar.' }
  }
}
