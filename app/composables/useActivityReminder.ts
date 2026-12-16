export type ReminderPermission = NotificationPermission | 'unsupported'

let reminderAudio: HTMLAudioElement | null = null
let audioUnlocked = false

const PROMPTED_STORAGE_KEY = 'gascatet-notification-prompted'

export function useActivityReminder() {
  const permission = useState<ReminderPermission>('activity-reminder-permission', () => 'unsupported')

  function refreshPermission() {
    if (!import.meta.client) return
    permission.value = 'Notification' in window ? Notification.permission : 'unsupported'
  }

  async function requestPermission() {
    if (!import.meta.client) return 'unsupported' as ReminderPermission
    if (!('Notification' in window)) {
      permission.value = 'unsupported'
      return permission.value
    }

    try {
      permission.value = await Notification.requestPermission()
    } catch (error) {
      console.warn('[reminder] Failed to request notification permission', error)
      refreshPermission()
    }

    return permission.value
  }

  function promptPermissionOnce() {
    if (!import.meta.client || !('Notification' in window)) return
    if (Notification.permission !== 'default') return

    try {
      if (window.localStorage.getItem(PROMPTED_STORAGE_KEY) === '1') return
      window.localStorage.setItem(PROMPTED_STORAGE_KEY, '1')
    } catch {
      // Tetap coba minta izin sekali meskipun localStorage tidak tersedia.
    }

    void requestPermission()
  }

  function getAudio() {
    if (!import.meta.client) return null
    if (!reminderAudio) {
      reminderAudio = new Audio('/sound/notifsound.mp3')
      reminderAudio.preload = 'auto'
      reminderAudio.volume = 1
    }
    return reminderAudio
  }

  function unlockReminderAudio() {
    if (!import.meta.client || audioUnlocked) return
    const audio = getAudio()
    if (!audio) return

    audioUnlocked = true
    audio.muted = true
    const playPromise = audio.play()
    if (!playPromise) return

    void playPromise
      .then(() => {
        audio.pause()
        audio.currentTime = 0
        audio.muted = false
      })
      .catch(() => {
        audio.muted = false
        audioUnlocked = false
      })
  }

  function playReminderSound() {
    const audio = getAudio()
    if (!audio) return

    audio.muted = false
    audio.currentTime = 0
    void audio.play().catch((error: unknown) => {
      console.warn('[reminder] Failed to play reminder sound', error)
    })
  }

  async function showSystemNotification(title: string, options: NotificationOptions) {
    if (!import.meta.client || !('Notification' in window)) return
    if (Notification.permission !== 'granted') return

    const notificationOptions: NotificationOptions = {
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      ...options
    }

    try {
      if ('serviceWorker' in navigator) {
        const registration = await navigator.serviceWorker.getRegistration('/')
        if (registration) {
          await registration.showNotification(title, notificationOptions)
          return
        }
      }

      const notification = new Notification(title, notificationOptions)
      notification.onclick = () => {
        window.focus()
        notification.close()
      }
    } catch (error) {
      console.warn('[reminder] Failed to show browser notification', error)
    }
  }

  return {
    permission,
    refreshPermission,
    requestPermission,
    promptPermissionOnce,
    unlockReminderAudio,
    playReminderSound,
    showSystemNotification
  }
}
