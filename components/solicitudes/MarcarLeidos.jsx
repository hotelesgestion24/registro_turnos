'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { marcarLeidos } from '@/lib/solicitudes-actions'

// Registra la confirmación de lectura de los avisos recibidos cuando la persona abre la pantalla
export default function MarcarLeidos({ ids }) {
  const router = useRouter()
  const clave = ids.join(',')
  useEffect(() => {
    if (!clave) return
    marcarLeidos(clave.split(',')).then(() => router.refresh()).catch(() => {})
  }, [clave, router])
  return null
}
