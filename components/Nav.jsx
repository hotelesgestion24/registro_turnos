'use client'
import { useEffect, useRef } from 'react'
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

// Íconos de la barra inferior del celular (trazos simples, 24×24)
const ICONOS = {
  '/admin/turnos': <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /><path d="m9 16 2 2 4-4" /></>,
  '/mis-turnos': <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /><path d="m9 16 2 2 4-4" /></>,
  '/admin/resumen': <><path d="M3 3v18h18" /><path d="M8 17v-5M13 17V8M18 17v-9" /></>,
  '/admin/estructura': <><rect x="9" y="2" width="6" height="6" rx="1" /><rect x="2" y="16" width="6" height="6" rx="1" /><rect x="16" y="16" width="6" height="6" rx="1" /><path d="M12 8v4M5 16v-2a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v2" /></>,
  '/cronograma': <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  '/admin/configuracion': <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />,
  '/admin/cambios': <><path d="m17 3 4 4-4 4" /><path d="M3 7h18" /><path d="m7 21-4-4 4-4" /><path d="M21 17H3" /></>,
  '/cambios': <><path d="m17 3 4 4-4 4" /><path d="M3 7h18" /><path d="m7 21-4-4 4-4" /><path d="M21 17H3" /></>,
  '/admin/usuarios': <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
  '/cuenta': <><circle cx="12" cy="12" r="10" /><circle cx="12" cy="10" r="3" /><path d="M6.2 18.5a7 7 0 0 1 11.6 0" /></>,
}

function Icono({ href }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONOS[href]}
    </svg>
  )
}

export default function Nav({ rol, nombre }) {
  const ruta = usePathname()
  const barra = useRef(null)
  const items = rol === 'admin' ? ADMIN : EMPLEADO
  const activo = (href) => ruta === href || ruta.startsWith(href + '/')

  // En el celular, deja visible la solapa actual dentro de la barra
  useEffect(() => {
    barra.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [ruta])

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
        ref={barra}
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-30 flex overflow-x-auto border-t border-linea bg-white pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
      >
        {items.map(([href, texto]) => (
          <Link
            key={href}
            href={href}
            aria-current={activo(href) ? 'page' : undefined}
            className={`flex min-w-[5.5rem] flex-1 shrink-0 flex-col items-center gap-1 whitespace-nowrap px-1 pb-2 pt-2 text-center text-[11px] font-semibold leading-tight ${
              activo(href) ? 'border-t-2 border-acento bg-acento/10 text-acento' : 'border-t-2 border-transparent text-suave'
            }`}
          >
            <Icono href={href} />
            <span>{texto}</span>
          </Link>
        ))}
      </nav>
    </>
  )
}
