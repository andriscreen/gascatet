<script setup lang="ts">
import { ArrowRight, Check, Clock3, Pause, Plus, RotateCcw } from '@lucide/vue'
import type { ActivityWithSessions } from '~/types/database'
import { formatClock, formatDuration } from '~/utils/activity'

const props = defineProps<{
  activity: ActivityWithSessions | null
  elapsedSeconds: number
  busy?: boolean
}>()

const emit = defineEmits<{
  pause: []
  complete: []
  switch: []
  start: []
}>()

const activeSession = computed(() =>
  props.activity?.activity_sessions.find((session) => !session.ended_at) ?? null
)
</script>

<template>
  <Card
    class="overflow-hidden rounded-3xl border-0 bg-[#223A5E] bg-cover bg-center text-white shadow-[0_20px_50px_rgba(34,58,94,0.2)]"
    :style="activity
      ? { backgroundImage: 'linear-gradient(135deg, rgba(34,58,94,0.62), rgba(34,58,94,0.78)), url(/assets/img/background2.png)' }
      : { backgroundImage: 'linear-gradient(135deg, rgba(34,58,94,0.78), rgba(34,58,94,0.88)), url(/assets/img/backgorund.png)' }"
  >
    <CardContent class="p-5 sm:p-7">
      <div class="flex items-start justify-between gap-4">
        <div>
          <div class="flex items-center gap-2 text-xs font-medium text-[#D0E1F2]">
            <span class="relative flex size-2">
              <span v-if="activity" class="absolute inline-flex size-full animate-ping rounded-full bg-[#6E9ECC] opacity-70" />
              <span class="relative inline-flex size-2 rounded-full" :class="activity ? 'bg-[#9FC0E3]' : 'bg-[#6E9ECC]'" />
            </span>
            {{ activity ? 'SESI SEDANG BERJALAN' : 'SIAP MULAI AKTIVITAS' }}
          </div>
          <h2 class="mt-4 max-w-xl text-xl font-semibold leading-snug sm:text-2xl">
            {{ activity?.title || 'Apa yang akan kamu kerjakan?' }}
          </h2>
          <p v-if="activity" class="mt-1 text-sm text-[#D0E1F2]">
            {{ activity.category }} <span class="mx-1 text-[#6E9ECC]">·</span> {{ activity.target_area }}
          </p>
          <p v-else class="mt-1 text-sm text-[#D0E1F2]">
            Pilih preset untuk mulai langsung, atau buat aktivitas baru.
          </p>
        </div>
        <div class="hidden size-12 shrink-0 place-items-center rounded-2xl bg-white/10 sm:grid">
          <Clock3 class="size-5 text-[#9FC0E3]" />
        </div>
      </div>

      <div class="mt-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="font-mono text-4xl font-semibold tracking-[0.08em] tabular-nums sm:text-5xl" aria-live="polite">
            {{ formatDuration(elapsedSeconds) }}
          </p>
          <p v-if="activeSession" class="mt-2 text-xs text-[#9FC0E3]">
            Dimulai pukul
            <span class="ml-1 font-mono tabular-nums text-[#D0E1F2]">
              {{ formatClock(activeSession.started_at, true) }}
            </span>
          </p>
          <p v-else class="mt-2 text-xs text-[#9FC0E3]">Total durasi aktif hari ini</p>
        </div>

        <Button
          v-if="!activity"
          class="h-11 rounded-full bg-white px-5 text-[#223A5E] hover:bg-[#D0E1F2]"
          :disabled="busy"
          @click="emit('start')"
        >
          <Plus class="size-4" />
          Buat aktivitas
          <ArrowRight class="size-4" />
        </Button>

        <div v-else class="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            class="h-10 rounded-full bg-[#355982] px-4 text-white hover:bg-[#4D79A8]"
            :disabled="busy"
            @click="emit('pause')"
          >
            <Pause class="size-4" />
            Tunda
          </Button>
          <Button
            variant="outline"
            class="h-10 rounded-full border-white/30 bg-transparent px-4 text-white hover:bg-white/10 hover:text-white"
            :disabled="busy"
            @click="emit('switch')"
          >
            <RotateCcw class="size-4" />
            Ganti
          </Button>
          <Button
            class="h-10 rounded-full bg-white px-4 text-[#223A5E] hover:bg-[#D0E1F2]"
            :disabled="busy"
            @click="emit('complete')"
          >
            <Check class="size-4" />
            Selesai
          </Button>
        </div>
      </div>
    </CardContent>
  </Card>
</template>
