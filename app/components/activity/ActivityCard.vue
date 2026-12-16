<script setup lang="ts">
import { Check, ChevronDown, Clock3, MapPin, Pencil, RotateCcw, Trash2 } from '@lucide/vue'
import ActivityNotesDialog from '~/components/activity/ActivityNotesDialog.vue'
import SessionEditDialog from '~/components/activity/SessionEditDialog.vue'
import { formatSessionRange, formatShortDuration } from '~/utils/activity'
import type { ActivitySession, ActivityWithSessions } from '~/types/database'

const props = defineProps<{
  activity: ActivityWithSessions
  elapsedSeconds: number
  busy?: boolean
  editable?: boolean
  deletable?: boolean
}>()

const emit = defineEmits<{
  resume: []
  complete: []
  updated: []
  delete: [activity: ActivityWithSessions]
}>()
const notesDialogOpen = ref(false)
const sessions = computed(() =>
  [...props.activity.activity_sessions].sort((a, b) =>
    new Date(a.started_at).getTime() - new Date(b.started_at).getTime()
  )
)
const editingSession = ref<ActivitySession | null>(null)
const editDialogOpen = computed({
  get: () => editingSession.value !== null,
  set: (value) => {
    if (!value) editingSession.value = null
  }
})

function statusLabel(status: ActivityWithSessions['status']) {
  if (status === 'in_progress') return 'Sedang berjalan'
  if (status === 'on_hold') return 'Tertunda'
  return 'Selesai'
}

function sessionDuration(startedAt: string, endedAt: string | null, seconds: number) {
  if (endedAt) return seconds
  return Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000))
}
</script>

<template>
  <Card class="rounded-2xl border-[#D0E1F2] bg-white shadow-sm">
    <CardContent class="p-4 sm:p-5">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <Badge
              class="rounded-full border-0 px-2.5 py-1 text-[11px]"
              :class="{
                'bg-[#223A5E] text-white': activity.status === 'in_progress',
                'bg-[#FFF2D7] text-[#8B5D12]': activity.status === 'on_hold',
                'bg-[#D0E1F2] text-[#223A5E]': activity.status === 'done'
              }"
            >
              <span v-if="activity.status === 'in_progress'" class="mr-1.5 size-1.5 animate-pulse rounded-full bg-[#9FC0E3]" />
              <Check v-else-if="activity.status === 'done'" class="mr-1 size-3" />
              {{ statusLabel(activity.status) }}
            </Badge>
            <span class="text-xs font-medium text-[#6E9ECC]">{{ activity.category }}</span>
          </div>
          <h3 class="mt-2 truncate font-semibold text-[#223A5E]">{{ activity.title }}</h3>
          <p class="mt-1 flex min-w-0 flex-wrap items-center gap-1 text-xs text-[#4D79A8]">
            <MapPin class="size-3.5" />
            {{ activity.target_area }}
            <span v-if="activity.quantity !== null" class="ml-1">· {{ activity.quantity }} {{ activity.unit }}</span>
          </p>
          <p v-if="activity.blocker_note" class="mt-2 inline-flex max-w-full items-center rounded-full bg-[#FFF2D7] px-2.5 py-1 text-xs text-[#8B5D12]">
            Kendala: {{ activity.blocker_note }}
          </p>
          <p v-if="activity.notes" class="mt-2 line-clamp-2 text-xs leading-5 text-[#4D79A8]">{{ activity.notes }}</p>
        </div>
        <div class="shrink-0 text-right">
          <p class="font-mono text-lg font-semibold tabular-nums text-[#223A5E]">{{ formatShortDuration(elapsedSeconds) }}</p>
          <p class="text-[11px] text-[#6E9ECC]">durasi aktif</p>
        </div>
      </div>

      <div class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6F0FA] pt-3">
        <details class="group min-w-0">
          <summary class="flex cursor-pointer list-none items-center gap-1 text-xs font-medium text-[#4D79A8]">
            <Clock3 class="size-3.5" />
            {{ sessions.length }} sesi tercatat
            <ChevronDown class="size-3.5 transition group-open:rotate-180" />
          </summary>
          <ol class="mt-3 space-y-2 border-l border-[#D0E1F2] pl-3">
            <li v-for="(session, index) in sessions" :key="session.id" class="relative text-xs text-[#355982]">
              <span class="absolute -left-[17px] top-1 size-2 rounded-full bg-[#6E9ECC]" />
              <span class="font-medium">Sesi {{ index + 1 }}</span>
              <span class="ml-2">{{ formatSessionRange(session.started_at, session.ended_at) }}</span>
              <span class="ml-1 text-[#6E9ECC]">
                ({{ formatShortDuration(sessionDuration(session.started_at, session.ended_at, session.duration_seconds)) }})
              </span>
              <Button
                v-if="session.ended_at"
                variant="link"
                class="ml-1 h-auto p-0 text-[11px] text-[#355982]"
                @click.prevent="editingSession = session"
              >
                Ubah waktu
              </Button>
            </li>
          </ol>
        </details>

        <div v-if="props.editable || props.deletable" class="flex shrink-0 items-center gap-2">
          <Button
            v-if="props.editable"
            size="sm"
            variant="outline"
            class="h-9 shrink-0 whitespace-nowrap rounded-full border-[#D0E1F2] px-3 text-[#355982]"
            @click="notesDialogOpen = true"
          >
            <Pencil class="size-3.5" />
            Edit catatan
          </Button>

          <Button
            v-if="props.deletable"
            size="sm"
            variant="outline"
            class="h-9 shrink-0 whitespace-nowrap rounded-full border-red-200 px-3 text-red-600 hover:bg-red-50 hover:text-red-700"
            @click="emit('delete', activity)"
          >
            <Trash2 class="size-3.5" />
            Hapus
          </Button>
        </div>

        <div v-if="activity.status === 'on_hold'" class="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            size="sm"
            class="h-9 shrink-0 rounded-full bg-[#5B9E7A] px-4 hover:bg-[#4A8766]"
            :disabled="busy"
            @click="emit('complete')"
          >
            <Check class="size-3.5" />
            Selesai
          </Button>
          <Button
            size="sm"
            class="h-9 shrink-0 rounded-full bg-[#355982] px-4 hover:bg-[#223A5E]"
            :disabled="busy"
            @click="emit('resume')"
          >
            <RotateCcw class="size-3.5" />
            Lanjutkan
          </Button>
        </div>
      </div>
    </CardContent>
  </Card>
  <SessionEditDialog
    v-if="editingSession"
    v-model:open="editDialogOpen"
    mode="edit"
    :session="editingSession"
    :activity="activity"
    @saved="emit('updated')"
  />
  <ActivityNotesDialog
    v-if="notesDialogOpen"
    v-model:open="notesDialogOpen"
    :activity="activity"
    @saved="emit('updated')"
  />
</template>
