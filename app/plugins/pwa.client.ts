export default defineNuxtPlugin(() => {
  if (import.meta.dev || !('serviceWorker' in navigator)) return

  void navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
    console.error('[pwa] Service worker registration failed', error)
  })
})
