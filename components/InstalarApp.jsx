'use client'
import { useEffect, useState } from 'react'

// El navegador avisa una sola vez que la app se puede instalar: se guarda el aviso para usarlo al tocar el botón.
if (typeof window !== 'undefined' && !window.__instalarAppEscucha) {
  window.__instalarAppEscucha = true
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    window.__instalarApp = e
  })
}

const yaInstalada = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true

const esIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

// Botón "Instalar app". Se oculta solo cuando la app ya está instalada (abierta como aplicación).
// oscuro = true para usarlo sobre un fondo oscuro.
export default function InstalarApp({ oscuro = false, className = '' }) {
  const [visible, setVisible] = useState(false)
  const [ios, setIos] = useState(false)
  const [ayuda, setAyuda] = useState(false)

  useEffect(() => {
    if (yaInstalada()) return
    setIos(esIOS())
    setVisible(true)
    const alInstalar = () => {
      window.__instalarApp = null
      setVisible(false)
    }
    window.addEventListener('appinstalled', alInstalar)
    return () => window.removeEventListener('appinstalled', alInstalar)
  }, [])

  async function instalar() {
    const aviso = window.__instalarApp
    if (aviso) {
      aviso.prompt()
      const { outcome } = await aviso.userChoice
      window.__instalarApp = null
      if (outcome === 'accepted') setVisible(false)
      return
    }
    // Sin aviso del navegador (iPhone u otros navegadores): se explican los pasos.
    setAyuda((v) => !v)
  }

  if (!visible) return null

  return (
    <div className={className}>
      <button
        type="button"
        onClick={instalar}
        aria-expanded={ayuda}
        className={`inline-flex items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-semibold transition-colors ${
          oscuro ? 'bg-white text-tinta hover:bg-papel' : 'border border-linea bg-white text-tinta hover:bg-papel'
        }`}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3v12" />
          <path d="m7 11 5 5 5-5" />
          <path d="M5 21h14" />
        </svg>
        Instalar app
      </button>
      {ayuda ? (
        <p role="status" className={`mt-2 max-w-xs text-sm ${oscuro ? 'text-white/90' : 'text-suave'}`}>
          {ios
            ? 'En iPhone o iPad: tocá el botón Compartir y elegí «Agregar a pantalla de inicio».'
            : 'Abrí el menú del navegador y elegí «Instalar aplicación» o «Agregar a pantalla de inicio».'}
        </p>
      ) : null}
    </div>
  )
}
