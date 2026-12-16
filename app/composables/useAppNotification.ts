export type AppNotificationType = 'error' | 'success' | 'info'

export interface AppNotification {
  type: AppNotificationType
  message: string
}

export function useAppNotification() {
  const notification = useState<AppNotification | null>('app-notification', () => null)
  const isOpen = useState<boolean>('app-notification-open', () => false)

  function showNotification(message: string, type: AppNotificationType = 'error') {
    if (!message) return
    notification.value = { type, message }
    isOpen.value = true
  }

  function dismissNotification() {
    isOpen.value = false
  }

  return { notification, isOpen, showNotification, dismissNotification }
}
