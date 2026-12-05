'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { logout } from '@/app/login/actions'

const ADMIN = [
  ['/admin/turnos', 'Turnos'],
  ['/admin/resumen', 'Resumen'],
  ['/admin/estructura', 'Estructura'],
  ['/cronograma', 'Cronograma'],
  ['/admin/configuracion', 'Configuración'],
  ['/admin/cambios', 'Solicitudes'],
  ['/admin/usuarios', 'Usuarios'],
  ['/cuenta', 'Cuenta'],
]
const EMPLEADO = [
  ['/mis-turnos', 'Mis turnos'],
  ['/cronograma', 'Cronograma'],
  ['/cambios', 'Solicitudes'],
  ['/cuenta', 'Cuenta'],
]

export default function Nav({ rol, nombre }) {
  const ruta = usePathname()
  const items = rol === 'admin' ? ADMIN : EMPLEADO
  const activo = (href) => ruta === href || ruta.startsWith(href + '/')

  return (
    <>
      {/* Computadora: barra lateral */}
      <aside className="fixed inset-y-0 left-0 hidden w-56 flex-col border-r border-linea bg-white px-4 py-6 md:flex print:hidden">
        <p className="text-xl font-bold tracking-tight">Turnos</p>
        <p className="mt-1 truncate text-sm text-suave">{nombre}</p>
        <nav className="mt-8 flex flex-1 flex-col gap-1" aria-label="Principal">
          {items.map(([href, texto]) => (
            <Link
              key={href}
              href={href}
              aria-current={activo(href) ? 'page' : undefined}
              className={`rounded-md px-3 py-2 text-sm font-medium ${
                activo(href) ? 'bg-tinta text-white' : 'text-tinta hover:bg-papel'
              }`}
            >
              {texto}
            </Link>
          ))}
        </nav>
        <form action={logout}>
          <button className="w-full rounded-md px-3 py-2 text-left text-sm text-suave hover:bg-papel">Cerrar sesión</button>
        </form>
      </aside>

      {/* Celular: barra inferior */}
      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-30 flex overflow-x-auto border-t border-linea bg-white pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
      >
        {items.map(([href, texto]) => (
          <Link
            key={href}
            href={href}
            aria-current={activo(href) ? 'page' : undefined}
            className={`min-w-[4.75rem] flex-1 shrink-0 whitespace-nowrap px-2 py-3 text-center text-xs font-semibold ${
              activo(href) ? 'border-t-2 border-acento text-acento' : 'border-t-2 border-transparent text-suave'
            }`}
          >
            {texto}
          </Link>
        ))}
      </nav>
    </>
  )
}
