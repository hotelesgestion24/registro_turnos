import { redirect } from 'next/navigation'
import { requirePerfil } from '@/lib/auth'
import SolicitudesPagina from '@/components/solicitudes/SolicitudesPagina'

export const metadata = { title: 'Solicitudes' }

export default async function Solicitudes() {
  const perfil = await requirePerfil()
  if (perfil.rol === 'admin') redirect('/admin/cambios')
  return <SolicitudesPagina perfil={perfil} />
}
