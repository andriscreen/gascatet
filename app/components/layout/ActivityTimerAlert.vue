<script setup lang="ts">
import { BellRing, Pause } from '@lucide/vue'
import { useActivityReminder } from '~/composables/useActivityReminder'
import { formatShortDuration } from '~/utils/activity'

const LONG_RUNNING_SECONDS = 2 * 60 * 60
const SNOOZE_MS = 15 * 60 * 1000
const ALERT_STORAGE_KEY = 'gascatet-long-activity-alerted-session'

const { activities, busy, getActiveSession, pauseActivity, serverNow } = useActivityTimer()
const { playReminderSound, showSystemNotification, unlockReminderAudio } = useActivityReminder()

const alertOpen = ref(false)
const mounted = ref(false)
const alertedSessionId = ref('')
const snoozed = ref<{ sessionId: string; until: number } | null>(null)

const runningActivity = computed(() =>
  activities.value.find((activity) => activity.status === 'in_progress') ?? null
)
const activeSession = computed(() =>
  runningActivity.value ? getActiveSession(runningActivity.value) : null
)
const elapsedSeconds = computed(() => {
  if (!activeSession.value) return 0
  return Math.max(
    0,
    Math.floor((serverNow.value - new Date(activeSession.value.started_at).getTime()) / 1000)
  )
})
const isLongRunning = computed(() =>
  Boolean(activeSession.value) && elapsedSeconds.value >= LONG_RUNNING_SECONDS
)

function readAlertedSession() {
  if (!import.meta.client) return ''
  try {
    return window.localStorage.getItem(ALERT_STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

function markAlerted(sessionId: string) {
  alertedSessionId.value = sessionId
  if (!import.meta.client) return
  try {
    window.localStorage.setItem(ALERT_STORAGE_KEY, sessionId)
  } catch {
    // localStorage bisa diblokir browser; alert tetap jalan selama halaman terbuka.
  }
}

function triggerAlert() {
  const activity = runningActivity.value
  const session = activeSession.value
  if (!activity || !session) return

  alertOpen.value = true
  playReminderSound()
  void showSystemNotification('Aktivitas sudah berjalan lebih dari 2 jam', {
    body: `${activity.title} sudah berjalan ${formatShortDuration(elapsedSeconds.value)} tanpa jeda. Jangan lupa jeda atau selesaikan.`,
    tag: `gascatet-long-activity-${session.id}`
  })
}

function maybeAlert() {
  if (!mounted.value || !activeSession.value || !isLongRunning.value) return

  const sessionId = activeSession.value.id
  if (snoozed.value) {
    if (snoozed.value.sessionId !== sessionId) {
      snoozed.value = null
    } else if (serverNow.value < snoozed.value.until) {
      return
    } else {
      snoozed.value = null
      alertedSessionId.value = ''
    }
  }

  if (alertedSessionId.value === sessionId) return

  markAlerted(sessionId)
  triggerAlert()
}

function snoozeAlert() {
  const sessionId = activeSession.value?.id
  alertOpen.value = false
  if (!sessionId) return
  snoozed.value = {
    sessionId,
    until: serverNow.value + SNOOZE_MS
  }
}

async function pauseFromAlert() {
  const activity = runningActivity.value
  if (!activity || busy.value) return

  const paused = await pauseActivity(activity.id)
  if (paused) {
    alertOpen.value = false
    snoozed.value = null
  }
}

watch(
  [() => activeSession.value?.id ?? null, isLongRunning, serverNow, mounted],
  maybeAlert
)

onMounted(() => {
  alertedSessionId.value = readAlertedSession()
  mounted.value = true
  window.addEventListener('pointerdown', unlockReminderAudio, { once: true, passive: true })
  window.addEventListener('keydown', unlockReminderAudio, { once: true })
  maybeAlert()
})

onBeforeUnmount(() => {
  window.removeEventListener('pointerdown', unlockReminderAudio)
  window.removeEventListener('keydown', unlockReminderAudio)
})
</script>

<template>
  <Dialog v-model:open="alertOpen">
    <DialogContent class="rounded-3xl sm:max-w-md">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2 text-[#8B5D12]">
          <BellRing class="size-5" />
          Aktivitas sudah 2 jam
        </DialogTitle>
        <DialogDescription v-if="runningActivity">
          Aktivitas <span class="font-semibold text-[#223A5E]">{{ runningActivity.title }}</span>
          sudah berjalan {{ formatShortDuration(elapsedSeconds) }} tanpa jeda.
          Jangan lupa jeda atau selesaikan agar catatan waktu tetap akurat.
        </DialogDescription>
      </DialogHeader>
      <DialogFooter class="gap-2 sm:gap-2">
        <Button
          type="button"
          variant="outline"
          class="rounded-full border-[#D0E1F2] text-[#355982]"
          @click="snoozeAlert"
        >
          Ingatkan 15 menit lagi
        </Button>
        <Button
          type="button"
          class="rounded-full bg-[#223A5E] hover:bg-[#355982]"
          :disabled="busy"
          @click="pauseFromAlert"
        >
          <Pause class="size-4" />
          {{ busy ? 'Menjeda…' : 'Jeda sekarang' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
