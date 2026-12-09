// Campos comunes del alta y la edición de usuarios
export default function UsuarioCampos({ u, color, prefijo, hoteles = [], asignados = [] }) {
  const id = (n) => `${prefijo}-${n}`
  return (
    <>
      <div>
        <label htmlFor={id('nom')} className="etiqueta">Apellido y nombre</label>
        <input id={id('nom')} name="apellido_nombre" required defaultValue={u?.apellido_nombre || ''} className="campo" />
      </div>
      <div>
        <label htmlFor={id('ali')} className="etiqueta">Alias (cómo se ve en pantalla)</label>
        <input id={id('ali')} name="alias" defaultValue={u?.alias || ''} className="campo" />
      </div>
      <div>
        <label htmlFor={id('mail')} className="etiqueta">Correo electrónico</label>
        <input id={id('mail')} name="email" type="email" required defaultValue={u?.email || ''} className="campo" />
      </div>
      <div>
        <label htmlFor={id('rol')} className="etiqueta">Nivel de permiso</label>
        <select id={id('rol')} name="rol" defaultValue={u?.rol || 'empleado'} className="campo">
          <option value="empleado">Empleado: ve solo sus turnos</option>
          <option value="admin">Administrador: carga turnos y usuarios</option>
        </select>
      </div>
      <div>
        <label htmlFor={id('gru')} className="etiqueta">Grupo (empleados, o administradores que también cargan turnos)</label>
        <select id={id('gru')} name="grupo" defaultValue={u?.grupo || ''} className="campo">
          <option value="">Sin grupo</option>
          <option value="Conserje">Conserje</option>
          <option value="Mucama">Housekeeping</option>
        </select>
      </div>
      <fieldset className="sm:col-span-2">
        <legend className="etiqueta">Hoteles donde trabaja (obligatorio si tiene grupo)</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {hoteles.map((h) => (
            <label key={h.id} className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" name="hoteles" value={h.id} defaultChecked={asignados.includes(h.id)} className="h-5 w-5" />
              {h.nombre}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2">
        <input type="checkbox" name="tambien_conserje" defaultChecked={!!u?.tambien_conserje} className="h-5 w-5" />
        Housekeeping que también cubre turnos como conserje (aparece en la grilla de conserjes)
      </label>
      <div>
        <label htmlFor={id('leg')} className="etiqueta">ID del empleado</label>
        <input id={id('leg')} name="legajo" type="number" min="1" defaultValue={u?.legajo || ''} className="campo" />
      </div>
      <div>
        <label htmlFor={id('col')} className="etiqueta">Color en el Resumen</label>
        <input id={id('col')} name="color" type="color" defaultValue={u?.color || color} className="h-11 w-full rounded-md border border-linea bg-white p-1" />
      </div>
    </>
  )
}
