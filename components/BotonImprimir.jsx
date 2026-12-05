'use client'

// Abre la ventana de impresión del navegador: ahí se elige "Guardar como PDF" o una impresora.
export default function BotonImprimir({ className = 'btn-sec', children = 'Imprimir / PDF' }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      title="Se abre la ventana de impresión: elegí «Guardar como PDF» o tu impresora"
      className={`${className} print:hidden`}
    >
      {children}
    </button>
  )
}
