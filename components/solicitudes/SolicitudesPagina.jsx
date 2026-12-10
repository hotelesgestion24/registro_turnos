import { createClient } from '@/lib/supabase/server'
import { adminClient } from '@/lib/supabase/admin'
import { traerTodo } from '@/lib/consultas'
import { hoy } from '@/lib/turnos'
import { fechaHora, motivoTexto } from '@/lib/cambios'
import NuevaSolicitud from './NuevaSolicitud'
import ListadoSolicitudes from './ListadoSolicitudes'
import MarcarLeidos from './MarcarLeidos'

// Pantalla de Solicitudes (la usan la administración y los empleados)
export default async function SolicitudesPagina({ perfil }) {
  const esAdmin = perfil.rol === 'admin'
  const supabase = createClient()

  // Personas disponibles en los desplegables: toda la administración y todas las personas activas que la
  // Estructura asigna como conserje o housekeeping a cada hotel (también quienes cubren como conserje).
  // Se leen con permiso de servidor porque un empleado no puede ver a los demás con sus propios permisos.
  const admin = adminClient()
  const [sol, codigos, hoteles, perfilesAct, asignaciones, prox] = await Promise.all([
    supabase.from('v_solicitudes').select('*').order('creado', { ascending: false }).limit(200),
    supabase.from('codigos_turno').select('*').order('codigo'),
    supabase.from('hoteles').select('*').order('id'),
    admin.from('perfiles').select('id,legajo,apellido_nombre,rol,grupo,tambien_conserje').eq('activo', true),
    admin.from('empleado_hoteles').select('empleado_id,hotel_id'),
    esAdmin
      ? Promise.resolve({ data: [] })
      : supabase.from('v_turnos').select('hotel_id,fecha,codigo').eq('empleado_id', perfil.id).gte('fecha', hoy()).not('codigo', 'is', null).order('fecha').limit(60),
  ])

  if (sol.error || perfilesAct.error) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">Solicitudes</h1>
        <p className="panel border-alerta p-4 text-sm">
          Falta ejecutar el <strong>parche 06</strong> en Supabase (SQL Editor) para usar las solicitudes con destinatarios.
        </p>
      </div>
    )
  }

  const solicitudes = sol.data || []
  const ids = solicitudes.map((s) => s.id)
  const dests = []
  for (let i = 0; i < ids.length; i += 150) {
    const { data } = await supabase.from('v_destinatarios').select('*').in('cambio_id', ids.slice(i, i + 150))
    dests.push(...(data || []))
  }
  const destPorId = {}
  ;(dests || []).forEach((d) => {
    ;(destPorId[d.cambio_id] ||= []).push(d)
  })

  const yo = { id: perfil.id, nombre: perfil.apellido_nombre, grupo: perfil.grupo }

  // Hoteles de cada persona según la Estructura (si la tabla todavía no existe, se asume que todas están en todos)
  const todosLosHoteles = (hoteles.data || []).map((h) => h.id)
  const hotelesDe = {}
  if (!asignaciones.error) (asignaciones.data || []).forEach((a) => (hotelesDe[a.empleado_id] ||= []).push(a.hotel_id))
  // Ordenadas por ID (legajo) creciente; la administración sin ID va al final
  const personas = (perfilesAct.data || [])
    .map((p) => ({ ...p, hoteles: asignaciones.error ? todosLosHoteles : hotelesDe[p.id] || [] }))
    .sort((a, b) => (a.legajo ?? 1e12) - (b.legajo ?? 1e12) || String(a.apellido_nombre).localeCompare(String(b.apellido_nombre), 'es'))

  // Lo que tiene que atender esta persona
  const mio = (s) => (destPorId[s.id] || []).find((d) => d.destinatario_id === perfil.id)
  const paraResponder = solicitudes.filter((s) => s.clase === 'solicitud' && s.modo === 'destinatarios' && s.estado === 'solicitada' && mio(s) && !mio(s).respuesta)
  const avisosNuevos = solicitudes.filter((s) => s.clase === 'aviso' && mio(s) && !mio(s).leido_en)

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold">Solicitudes</h1>

      {avisosNuevos.length ? (
        <section aria-labelledby="avisos" className="panel border-acento p-4">
          <h2 id="avisos" className="text-lg font-bold">
            {avisosNuevos.length === 1 ? 'Recibiste un aviso nuevo' : `Recibiste ${avisosNuevos.length} avisos nuevos`}
          </h2>
          <p className="mb-2 text-sm text-suave">Al abrir esta pantalla quedan registrados como notificados. No hace falta responder.</p>
          <ul className="space-y-2 text-sm">
            {avisosNuevos.map((s) => (
              <li key={s.id}>
                <span className="tabular-nums text-suave">{fechaHora(s.creado)}</span> · <strong>{s.remitente}</strong> · {motivoTexto(s)}
                {s.comentarios ? <span className="text-suave"> — {s.comentarios}</span> : null}
              </li>
            ))}
          </ul>
          <MarcarLeidos ids={avisosNuevos.map((s) => s.id)} />
        </section>
      ) : null}

      {paraResponder.length ? (
        <section aria-labelledby="conf" className="panel border-alerta p-4">
          <h2 id="conf" className="text-lg font-bold">
            {paraResponder.length === 1 ? 'Tenés una solicitud para responder' : `Tenés ${paraResponder.length} solicitudes para responder`}
          </h2>
          <p className="text-sm text-suave">Respondé desde la columna «Respuesta» del listado: elegí Aceptada o Rechazada y, si querés, escribí una observación.</p>
        </section>
      ) : null}

      <section aria-label="Nueva solicitud o aviso">
        <NuevaSolicitud
          esAdmin={esAdmin}
          yo={yo}
          personas={personas}
          hoteles={hoteles.data || []}
          codigos={codigos.data || []}
          proximos={prox.data || []}
        />
      </section>

      <section aria-labelledby="listado">
        <h2 id="listado" className="mb-3 text-xl font-bold">Listado ({solicitudes.length})</h2>
        <ListadoSolicitudes solicitudes={solicitudes} destPorId={destPorId} yo={yo} esAdmin={esAdmin} />
      </section>
    </div>
  )
}
