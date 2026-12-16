<script setup lang="ts">
import { Activity, Clock3, Search } from '@lucide/vue'
import type { ActivitySession, ActivityWithSessions, Profile } from '~/types/database'
import { formatClock, formatDuration } from '~/utils/activity'

type MonitorStatus = 'running' | 'paused' | 'idle'

interface MonitorRow {
  profile: Profile
  activity: ActivityWithSessions | null
  status: MonitorStatus
}

const { profile, loading: profileLoading } = useActivityTimer()
const { activities, errorMessage, loading, profiles, serverNow } = useSupervisorMonitor()

const search = ref('')
const statusFilter = ref<MonitorStatus | 'all'>('all')
const statusOptions: Array<{ value: MonitorStatus | 'all'; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'running', label: 'Sedang berjalan' },
  { value: 'paused', label: 'Tertunda' },
  { value: 'idle', label: 'Tidak ada aktivitas' }
]

watch([profile, profileLoading], ([value, isLoading]) => {
  if (!isLoading && value && value.role !== 'spv') {
    void navigateTo('/')
  }
}, { immediate: true })

const monitorRows = computed<MonitorRow[]>(() => {
  const runningByUser = new Map<string, ActivityWithSessions>()
  const pausedByUser = new Map<string, ActivityWithSessions>()

  for (const activity of activities.value) {
    if (activity.status === 'in_progress') {
      runningByUser.set(activity.user_id, activity)
    } else if (activity.status === 'on_hold' && !pausedByUser.has(activity.user_id)) {
      pausedByUser.set(activity.user_id, activity)
    }
  }

  const statusRank: Record<MonitorStatus, number> = { running: 0, paused: 1, idle: 2 }

  return profiles.value.map((userProfile) => {
    const activity = runningByUser.get(userProfile.id)
      ?? pausedByUser.get(userProfile.id)
      ?? null
    const status: MonitorStatus = activity?.status === 'in_progress'
      ? 'running'
      : activity
        ? 'paused'
        : 'idle'

    return { profile: userProfile, activity, status }
  }).sort((a, b) =>
    statusRank[a.status] - statusRank[b.status]
    || a.profile.full_name.localeCompare(b.profile.full_name)
  )
})

const filteredRows = computed(() => {
  const query = search.value.trim().toLowerCase()
  let result = monitorRows.value

  if (statusFilter.value !== 'all') {
    result = result.filter((row) => row.status === statusFilter.value)
  }

  if (query) {
    result = result.filter((row) => [
      row.profile.full_name,
      row.profile.role_title,
      row.profile.work_area,
      row.activity?.title,
      row.activity?.category,
      row.activity?.target_area
    ].filter(Boolean).join(' ').toLowerCase().includes(query))
  }

  return result
})

const runningCount = computed(() => monitorRows.value.filter((row) => row.status === 'running').length)
const pausedCount = computed(() => monitorRows.value.filter((row) => row.status === 'paused').length)
const idleCount = computed(() => monitorRows.value.filter((row) => row.status === 'idle').length)

function openSession(activity: ActivityWithSessions): ActivitySession | null {
  return activity.activity_sessions.find((session) => !session.ended_at) ?? null
}

function elapsedSeconds(activity: ActivityWithSessions) {
  return activity.activity_sessions.reduce((sum, session) => {
    if (session.ended_at) return sum + session.duration_seconds
    return sum + Math.max(
      0,
      Math.floor((serverNow.value - new Date(session.started_at).getTime()) / 1000)
    )
  }, 0)
}

function activeSessionStart(activity: ActivityWithSessions) {
  const session = openSession(activity)
  return session ? `Sesi berjalan sejak ${formatClock(session.started_at, true)}` : ''
}

function initials(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('')
}

function statusLabel(status: MonitorStatus) {
  if (status === 'running') return 'Sedang berjalan'
  if (status === 'paused') return 'Tertunda'
  return 'Tidak ada aktivitas'
}
</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <p class="text-sm font-medium text-[#4D79A8]">Pemantauan tim</p>
        <h1 class="mt-1 text-2xl font-bold tracking-tight text-[#223A5E] sm:text-3xl">Pantauan aktivitas</h1>
        <p class="mt-2 text-sm text-[#4D79A8]">
          Aktivitas anggota diperbarui otomatis saat status, ganti aktivitas, atau jeda berubah.
        </p>
      </div>
      <div class="inline-flex items-center gap-2 self-start rounded-full border border-[#D0E1F2] bg-[#F3F8FD] px-3 py-2 text-xs font-medium text-[#355982] sm:self-auto">
        <span class="relative flex size-2">
          <span class="absolute inline-flex size-full animate-ping rounded-full bg-[#5B9E7A] opacity-70" />
          <span class="relative inline-flex size-2 rounded-full bg-[#5B9E7A]" />
        </span>
        Real time · {{ loading ? 'Memperbarui…' : 'Tersinkron' }}
      </div>
    </header>

    <div
      v-if="errorMessage"
      role="alert"
      class="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
    >
      {{ errorMessage }}
    </div>

    <div class="grid grid-cols-3 gap-3 sm:gap-4">
      <div class="rounded-2xl bg-[#223A5E] p-4 text-white">
        <p class="text-[11px] leading-4 text-[#D0E1F2]">Sedang berjalan</p>
        <p class="mt-2 text-xl font-bold tabular-nums sm:text-2xl">{{ runningCount }}</p>
      </div>
      <div class="rounded-2xl bg-[#FFF2D7] p-4 text-[#8B5D12]">
        <p class="text-[11px] leading-4">Tertunda</p>
        <p class="mt-2 text-xl font-bold tabular-nums sm:text-2xl">{{ pausedCount }}</p>
      </div>
      <div class="rounded-2xl bg-[#F3F8FD] p-4 text-[#223A5E]">
        <p class="text-[11px] leading-4 text-[#4D79A8]">Tanpa aktivitas</p>
        <p class="mt-2 text-xl font-bold tabular-nums sm:text-2xl">{{ idleCount }}</p>
      </div>
    </div>

    <div class="flex flex-col gap-3">
      <div class="relative">
        <Search class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#6E9ECC]" />
        <Input v-model="search" class="rounded-full pl-10" placeholder="Cari nama, area, atau aktivitas…" />
      </div>
      <div class="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        <Button
          v-for="option in statusOptions"
          :key="option.value"
          size="sm"
          :variant="statusFilter === option.value ? 'default' : 'outline'"
          class="shrink-0 rounded-full"
          :class="statusFilter === option.value ? 'bg-[#223A5E] hover:bg-[#355982]' : 'border-[#D0E1F2] text-[#355982]'"
          @click="statusFilter = option.value"
        >
          {{ option.label }}
        </Button>
      </div>
    </div>

    <div v-if="loading && !profiles.length" class="rounded-3xl border border-[#D0E1F2] bg-white py-12 text-center text-sm text-[#6E9ECC]">
      Memuat pantauan aktivitas…
    </div>
    <div v-else-if="!filteredRows.length" class="rounded-3xl border border-dashed border-[#9FC0E3] bg-white px-4 py-12 text-center">
      <Activity class="mx-auto size-8 text-[#6E9ECC]" />
      <p class="mt-3 font-semibold text-[#223A5E]">Tidak ada anggota yang cocok</p>
      <p class="mt-1 text-sm text-[#4D79A8]">Ubah filter atau kata pencarian.</p>
    </div>
    <div v-else class="space-y-3">
      <Card
        v-for="row in filteredRows"
        :key="row.profile.id"
        class="rounded-2xl border-[#D0E1F2] bg-white shadow-sm"
      >
        <CardContent class="p-4 sm:p-5">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex min-w-0 items-start gap-3">
              <span class="grid size-11 shrink-0 place-items-center rounded-full bg-[#E6F0FA] text-sm font-bold text-[#223A5E]">
                {{ initials(row.profile.full_name) }}
              </span>
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <h3 class="truncate font-semibold text-[#223A5E]">
                    {{ row.profile.full_name || 'Anggota tanpa nama' }}
                  </h3>
                  <Badge
                    class="rounded-full border-0 px-2.5 py-1 text-[11px]"
                    :class="{
                      'bg-[#223A5E] text-white': row.status === 'running',
                      'bg-[#FFF2D7] text-[#8B5D12]': row.status === 'paused',
                      'bg-[#D0E1F2] text-[#223A5E]': row.status === 'idle'
                    }"
                  >
                    <span
                      v-if="row.status === 'running'"
                      class="mr-1.5 size-1.5 animate-pulse rounded-full bg-[#9FC0E3]"
                    />
                    {{ statusLabel(row.status) }}
                  </Badge>
                </div>
                <p class="mt-1 truncate text-xs text-[#4D79A8]">
                  {{ row.profile.role_title }} · {{ row.profile.work_area }}
                </p>
              </div>
            </div>
            <div v-if="row.activity" class="shrink-0 text-right">
              <p class="font-mono text-lg font-semibold tabular-nums text-[#223A5E]">
                {{ formatDuration(elapsedSeconds(row.activity)) }}
              </p>
              <p class="text-[11px] text-[#6E9ECC]">durasi aktivitas</p>
            </div>
          </div>

          <div
            v-if="row.activity"
            class="mt-4 rounded-2xl bg-[#F3F8FD] p-3 sm:flex sm:items-center sm:justify-between sm:gap-4"
          >
            <div class="min-w-0">
              <p class="truncate text-sm font-semibold text-[#223A5E]">{{ row.activity.title }}</p>
              <p class="mt-1 truncate text-xs text-[#4D79A8]">
                {{ row.activity.category }} · {{ row.activity.target_area }}
              </p>
              <p
                v-if="activeSessionStart(row.activity)"
                class="mt-2 flex items-center gap-1.5 text-xs text-[#6E9ECC]"
              >
                <Clock3 class="size-3.5" />
                {{ activeSessionStart(row.activity) }}
              </p>
            </div>
            <span class="mt-3 inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#355982] sm:mt-0">
              <Activity class="size-3.5" />
              {{ row.activity.activity_date }}
            </span>
          </div>

          <div
            v-else
            class="mt-4 rounded-2xl border border-dashed border-[#9FC0E3] bg-white px-3 py-4 text-center text-sm text-[#4D79A8]"
          >
            Belum ada aktivitas berjalan atau tertunda.
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
