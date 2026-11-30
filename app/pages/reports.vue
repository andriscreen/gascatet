<script setup lang="ts">
import { ClipboardCopy, Download, FileBarChart, TrendingUp } from '@lucide/vue'
import { formatDate, formatShortDuration } from '~/utils/activity'

const { activities, errorMessage, getElapsedSeconds, today } = useActivityTimer()
const { categoryBreakdown, toCsv, toStandupText } = useReports()
type ReportPeriod = 'day' | 'week' | 'month' | 'custom'
const period = ref<ReportPeriod>('day')
const periodOptions: Array<{ value: ReportPeriod; label: string }> = [
  { value: 'day', label: 'Hari ini' },
  { value: 'week', label: 'Minggu ini' },
  { value: 'month', label: 'Bulan ini' },
  { value: 'custom', label: 'Rentang khusus' }
]
const customStart = ref(today.value)
const customEnd = ref(today.value)
const actionMessage = ref('')
const actionError = ref('')

function localDateKey(date: Date) {
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 10)
}

const rangeStart = computed(() => {
  if (period.value === 'custom') return customStart.value
  const date = new Date(`${today.value}T12:00:00`)
  if (period.value === 'day') return today.value
  if (period.value === 'week') {
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
  } else {
    date.setDate(1)
  }
  return localDateKey(date)
})
const rangeEnd = computed(() => period.value === 'custom' ? customEnd.value : today.value)

const reportActivities = computed(() =>
  activities.value
    .filter((activity) => activity.activity_date >= rangeStart.value && activity.activity_date <= rangeEnd.value)
    .map((activity) => ({
      ...activity,
      total_duration_seconds: getElapsedSeconds(activity)
    }))
)
const breakdown = computed(() => categoryBreakdown(reportActivities.value))
const totalSeconds = computed(() =>
  reportActivities.value.reduce((sum, activity) => sum + activity.total_duration_seconds, 0)
)
const completedActivities = computed(() => reportActivities.value.filter((activity) => activity.status === 'done'))
const completedCount = computed(() => completedActivities.value.length)
const completedSeconds = computed(() =>
  completedActivities.value.reduce((sum, activity) => sum + activity.total_duration_seconds, 0)
)
const averageSeconds = computed(() =>
  completedCount.value ? Math.floor(completedSeconds.value / completedCount.value) : 0
)
const periodLabel = computed(() => {
  if (period.value === 'day') return formatDate(new Date(`${today.value}T12:00:00`))
  if (period.value === 'week') return 'Minggu ini'
  if (period.value === 'month') {
    return formatDate(new Date(`${today.value}T12:00:00`), { month: 'long', year: 'numeric' })
  }
  return `${formatDate(new Date(`${rangeStart.value}T12:00:00`), { day: 'numeric', month: 'short' })} – ${formatDate(new Date(`${rangeEnd.value}T12:00:00`), { day: 'numeric', month: 'short', year: 'numeric' })}`
})

function setPeriod(value: ReportPeriod) {
  period.value = value
}

function downloadCsv() {
  actionError.value = ''
  actionMessage.value = ''

  const blob = new Blob([`\uFEFF${toCsv(reportActivities.value)}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `gascatet-${today.value}.csv`
  anchor.click()
  URL.revokeObjectURL(url)
  actionMessage.value = 'Laporan CSV berhasil diunduh.'
}

async function copyStandup() {
  actionError.value = ''
  actionMessage.value = ''

  try {
    await navigator.clipboard.writeText(toStandupText(reportActivities.value, periodLabel.value))
    actionMessage.value = 'Rekap berhasil disalin.'
  } catch {
    actionError.value = 'Clipboard tidak tersedia di browser ini. Coba unduh CSV.'
  }
}

</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <p class="text-sm font-medium text-[#4D79A8]">Insight kerja</p>
        <h1 class="mt-1 text-2xl font-bold tracking-tight text-[#223A5E] sm:text-3xl">Rekap & laporan</h1>
        <p class="mt-2 text-sm text-[#4D79A8]">{{ periodLabel }}</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <Button variant="outline" class="rounded-full border-[#D0E1F2] bg-white text-[#355982]" @click="copyStandup">
          <ClipboardCopy class="size-4" />
          Salin rekap
        </Button>
        <Button class="rounded-full bg-[#223A5E] hover:bg-[#355982]" @click="downloadCsv">
          <Download class="size-4" />
          Unduh CSV
        </Button>
      </div>
    </header>

    <div class="flex gap-2 overflow-x-auto pb-1">
      <Button
        v-for="option in periodOptions"
        :key="option.value"
        size="sm"
        :variant="period === option.value ? 'default' : 'outline'"
        class="shrink-0 rounded-full"
        :class="period === option.value ? 'bg-[#223A5E] hover:bg-[#355982]' : 'border-[#D0E1F2] text-[#355982]'"
        @click="setPeriod(option.value)"
      >
        {{ option.label }}
      </Button>
    </div>
    <div v-if="period === 'custom'" class="grid gap-3 rounded-2xl border border-[#D0E1F2] bg-white p-4 sm:grid-cols-2">
      <div class="space-y-2">
        <Label for="report-start">Dari tanggal</Label>
        <Input id="report-start" v-model="customStart" type="date" />
      </div>
      <div class="space-y-2">
        <Label for="report-end">Sampai tanggal</Label>
        <Input id="report-end" v-model="customEnd" type="date" />
      </div>
    </div>
    <p v-if="period === 'custom' && customEnd < customStart" role="alert" class="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">
      Tanggal akhir harus sama atau setelah tanggal awal.
    </p>

    <p v-if="errorMessage" role="alert" class="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{{ errorMessage }}</p>
    <p v-if="actionMessage" role="status" class="rounded-2xl bg-[#E6F0FA] px-4 py-3 text-sm text-[#223A5E]">{{ actionMessage }}</p>
    <p v-if="actionError" role="alert" class="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{{ actionError }}</p>

    <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <Card class="rounded-3xl border-[#D0E1F2] bg-white shadow-sm">
        <CardContent class="p-5">
          <p class="text-sm text-[#4D79A8]">Durasi aktif</p>
          <p class="mt-3 text-2xl font-bold tabular-nums text-[#223A5E]">{{ formatShortDuration(totalSeconds) }}</p>
          <p class="mt-1 text-xs text-[#6E9ECC]">akumulasi seluruh sesi</p>
        </CardContent>
      </Card>
      <Card class="rounded-3xl border-[#D0E1F2] bg-white shadow-sm">
        <CardContent class="p-5">
          <p class="text-sm text-[#4D79A8]">Aktivitas selesai</p>
          <p class="mt-3 text-2xl font-bold text-[#223A5E]">{{ completedCount }} <span class="text-sm font-medium">tugas</span></p>
          <p class="mt-1 text-xs text-[#6E9ECC]">pada periode ini</p>
        </CardContent>
      </Card>
      <Card class="rounded-3xl border-[#D0E1F2] bg-white shadow-sm">
        <CardContent class="p-5">
          <p class="text-sm text-[#4D79A8]">Rata-rata per tugas</p>
          <p class="mt-3 text-2xl font-bold text-[#223A5E]">{{ formatShortDuration(averageSeconds) }}</p>
          <p class="mt-1 text-xs text-[#6E9ECC]">berdasarkan tugas selesai</p>
        </CardContent>
      </Card>
    </div>

    <Card class="rounded-3xl border-[#D0E1F2] bg-white shadow-sm">
      <CardHeader>
        <div class="flex items-center justify-between gap-3">
          <div>
            <CardTitle class="text-base text-[#223A5E]">Durasi per kategori</CardTitle>
            <CardDescription class="mt-1">Proporsi waktu kerja pada {{ periodLabel.toLowerCase() }}</CardDescription>
          </div>
          <FileBarChart class="size-5 text-[#6E9ECC]" />
        </div>
      </CardHeader>
      <CardContent>
        <div v-if="!breakdown.length" class="rounded-2xl bg-[#F3F8FD] px-4 py-10 text-center text-sm text-[#4D79A8]">
          Belum ada data untuk periode ini.
        </div>
        <div v-else class="space-y-5">
          <div v-for="item in breakdown" :key="item.category">
            <div class="mb-2 flex items-center justify-between gap-3 text-sm">
              <span class="font-medium text-[#223A5E]">{{ item.category }}</span>
              <span class="shrink-0 text-xs tabular-nums text-[#4D79A8]">
                {{ formatShortDuration(item.seconds) }} · {{ item.percentage }}%
              </span>
            </div>
            <div class="h-2.5 overflow-hidden rounded-full bg-[#E6F0FA]">
              <div
                class="h-full rounded-full bg-[#355982] transition-all"
                :style="{ width: `${item.percentage}%` }"
              />
            </div>
            <p class="mt-1.5 flex items-center gap-1 text-xs text-[#6E9ECC]">
              <TrendingUp class="size-3" />
              {{ item.tasks }} aktivitas
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  </div>
</template>
