/** Notificaciones del sistema (las del navegador). Si no hay permiso, no hace nada. */
export async function pedirPermisoNotificaciones(): Promise<boolean> {
  if (!('Notification' in window)) return false
  if (Notification.permission === 'granted') return true
  if (Notification.permission === 'denied') return false
  return (await Notification.requestPermission()) === 'granted'
}

export function notificar(titulo: string, cuerpo?: string, etiqueta?: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  new Notification(titulo, { body: cuerpo, tag: etiqueta, icon: '/favicon.svg' })
}
