// Largo mínimo de contraseña que acepta la aplicación.
export const CLAVE_MIN = 4

// Supabase Auth exige por defecto un mínimo de 6 caracteres. Para permitir contraseñas
// de 4 o 5 caracteres, a esas contraseñas se les agrega un sufijo interno antes de
// enviarlas a Supabase. La persona siempre escribe solo su contraseña: el sufijo no se
// muestra ni se pide en ningún lado. Las contraseñas de 6 o más caracteres se envían tal cual.
//
// Opcional: definí CLAVE_SUFIJO en las variables de entorno (Vercel y .env.local) con un texto
// propio. Hacelo ANTES de crear usuarios con contraseñas cortas y no lo cambies después,
// porque esas contraseñas dejarían de funcionar y habría que volver a asignarlas.
const SUFIJO = process.env.CLAVE_SUFIJO || '-turnos-app'

export function claveSupabase(clave) {
  return clave.length >= 6 ? clave : clave + SUFIJO
}
