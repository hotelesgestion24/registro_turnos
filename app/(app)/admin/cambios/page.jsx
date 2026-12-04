import { requirePerfil } from '@/lib/auth'
import SolicitudesPagina from '@/components/solicitudes/SolicitudesPagina'

export const metadata = { title: 'Solicitudes' }

// El acceso solo para administradores lo controla app/(app)/admin/layout.jsx
export default async function AdminSolicitudes() {
  const perfil = await requirePerfil()
  return <SolicitudesPagina perfil={perfil} />
}
