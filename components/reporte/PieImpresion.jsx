'use client'
import { useEffect, useRef } from 'react'

const formato = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires',
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
})

// Pie del reporte: fecha y hora en que se imprime. Va al final de la hoja (dentro de <HojaImpresion pie={...}>)
// y solo se ve al imprimir o guardar como PDF. Se actualiza justo antes de abrir la ventana de impresión.
export default function PieImpresion() {
  const ref = useRef(null)
  useEffect(() => {
    const poner = () => {
      if (ref.current) ref.current.textContent = formato.format(new Date()).replace(', ', ' ') + ' hs'
    }
    poner()
    window.addEventListener('beforeprint', poner)
    return () => window.removeEventListener('beforeprint', poner)
  }, [])
  return (
    <p className="hoja-pie">
      Fecha y hora de impresión: <span ref={ref} />
    </p>
  )
}
