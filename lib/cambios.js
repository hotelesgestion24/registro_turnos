import { fechaCorta } from '@/lib/turnos'

export const TIPOS = {
  permutacion: 'Permutación',
  reprogramacion: 'Reprogramación',
  cancelacion_franco: 'Cancelación de franco',
}

export const MODOS = {
  solicitud: 'Pedido del empleado',
  con_reemplazante: 'Pedido con reemplazante',
  directo: 'Cargado por la administración',
  empresa: 'Propuesta de la empresa',
}

export const ESTADOS = {
  solicitada: { texto: 'Pendiente', clase: 'bg-amber-100 text-amber-900' },
  aceptada: { texto: 'Aceptado', clase: 'bg-emerald-100 text-emerald-900' },
  rechazada: { texto: 'Rechazado', clase: 'bg-rose-100 text-rose-900' },
}

export function estadoDetalle(c) {
  if (c.modo === 'empresa') {
    if (c.estado === 'aceptada') return `${c.solicitante} confirmó el cambio y ya está aplicado.`
    if (c.estado === 'rechazada') return c.solicitante_acepta === false ? `${c.solicitante} no confirmó el cambio.` : 'La propuesta fue anulada.'
    return `Esperando la confirmación de ${c.solicitante}.`
  }
  if (c.estado === 'aceptada') return 'Aplicado en tus turnos.'
  if (c.estado === 'rechazada') {
    return c.modo === 'con_reemplazante' && c.reemplazante_acepta === false
      ? `${c.reemplazante} no aceptó el cambio.`
      : 'El cambio fue rechazado.'
  }
  if (c.modo === 'con_reemplazante') {
    if (c.reemplazante_acepta === true) return `${c.reemplazante} aceptó. Falta la aprobación del administrador.`
    return `Esperando respuesta de ${c.reemplazante}.`
  }
  return 'Esperando la aprobación del administrador.'
}

export function resumenCambio(c) {
  let t = `${c.solicitante} cede su turno ${c.turno_origen} del ${fechaCorta(c.fecha_origen)}`
  if (c.reemplazante) t += ` a ${c.reemplazante}`
  if (c.fecha_cambiado) {
    t += `; a cambio trabaja el ${fechaCorta(c.fecha_cambiado)}`
    if (c.turno_cambiado) t += ` (${c.turno_cambiado})`
  }
  return t + '.'
}

// Texto para el empleado: qué cambió en SUS turnos
export function novedadPara(c, yo) {
  if (c.reemplazante_id === yo) {
    let t = `Cubrís el turno ${c.turno_origen} del ${fechaCorta(c.fecha_origen)} (${c.hotel}) en lugar de ${c.solicitante}.`
    if (c.tipo === 'permutacion' && c.fecha_cambiado) t += ` El ${fechaCorta(c.fecha_cambiado)} quedás libre.`
    return t
  }
  let t = `Dejás tu turno ${c.turno_origen} del ${fechaCorta(c.fecha_origen)} (${c.hotel})${c.reemplazante ? `; lo cubre ${c.reemplazante}` : ''}.`
  if (c.fecha_cambiado) t += ` Trabajás el ${fechaCorta(c.fecha_cambiado)}${c.turno_cambiado ? ` (${c.turno_cambiado})` : ''}.`
  return t
}

// ---------- Solicitudes y avisos ----------
export const CLASES = { solicitud: 'Solicitud', aviso: 'Aviso' }

// Motivos disponibles. "origen" indica quién lo carga normalmente (el empleado o la empresa/administración).
// reemplazante / nuevo: qué datos son obligatorios para ese motivo.
export const MOTIVOS = {
  perm_turno: {
    texto: 'Solicitud de Permutación de Turno (solicitada por el empleado)',
    corto: 'Permutación de turno',
    clase: 'solicitud', tipo: 'permutacion', origen: 'empleado', reemplazante: true, nuevo: true,
  },
  reprog_franco: {
    texto: 'Solicitud de Reprogramación de Franco (solicitada por la empresa)',
    corto: 'Reprogramación de franco',
    clase: 'solicitud', tipo: 'reprogramacion', origen: 'empresa', reemplazante: false, nuevo: true,
  },
  aviso_emergencia: {
    texto: 'Aviso de Emergencia (informado por el empleado)',
    corto: 'Emergencia',
    clase: 'aviso', tipo: 'reprogramacion', origen: 'empleado', reemplazante: false, nuevo: false,
  },
  aviso_reprog: {
    texto: 'Aviso de Reprogramación de turno (informado por la empresa)',
    corto: 'Reprogramación de turno',
    clase: 'aviso', tipo: 'reprogramacion', origen: 'empresa', reemplazante: false, nuevo: true,
  },
}

export const ESTADOS_SOLICITUD = {
  solicitada: { texto: 'Pendiente', clase: 'bg-amber-100 text-amber-900' },
  aceptada: { texto: 'Aceptada', clase: 'bg-emerald-100 text-emerald-900' },
  rechazada: { texto: 'Rechazada', clase: 'bg-rose-100 text-rose-900' },
  enviado: { texto: 'Enviado', clase: 'bg-amber-100 text-amber-900' },
  notificado: { texto: 'Notificado', clase: 'bg-emerald-100 text-emerald-900' },
}

// Estado que se muestra en el listado. Un aviso pasa a "Notificado" cuando todos sus destinatarios lo leyeron.
export function estadoSolicitud(s, dests = []) {
  if (s.clase === 'aviso') {
    const todos = dests.length > 0 && dests.every((d) => d.leido_en)
    return ESTADOS_SOLICITUD[todos ? 'notificado' : 'enviado']
  }
  return ESTADOS_SOLICITUD[s.estado]
}

// Fecha y hora en horario de Argentina
export function fechaHora(iso) {
  if (!iso) return ''
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(iso))
}

export function motivoTexto(s) {
  if (s.motivo_tipo && MOTIVOS[s.motivo_tipo]) return MOTIVOS[s.motivo_tipo].corto
  return TIPOS[s.tipo] || s.tipo
}

// Texto de una solicitud o aviso desde el punto de vista de una persona (para el Cronograma)
export function textoNovedad(s, yo) {
  const hotel = s.hotel ? ` (${s.hotel})` : ''
  let t
  if (s.reemplazante_id === yo) {
    t = `Cubrís el turno ${s.turno_origen} del ${fechaCorta(s.fecha_origen)}${hotel} en lugar de ${s.responsable}.`
    if (s.tipo === 'permutacion' && s.fecha_cambiado) t += ` El ${fechaCorta(s.fecha_cambiado)} quedás libre.`
    return t
  }
  const motivo = motivoTexto(s)
  t = `${motivo}: turno ${s.turno_origen || ''} del ${fechaCorta(s.fecha_origen)}${hotel}`.replace('  ', ' ')
  t += s.reemplazante ? `; lo cubre ${s.reemplazante}.` : '.'
  if (s.fecha_cambiado) t += ` Pasa al ${fechaCorta(s.fecha_cambiado)}${s.turno_cambiado ? ` (${s.turno_cambiado})` : ''}.`
  if (s.comentarios) t += ` ${s.comentarios}`
  return t
}
