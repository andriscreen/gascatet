<script setup lang="ts">
import { ClipboardCopy, Download, FileBarChart, TrendingUp } from '@lucide/vue'
import { useAppNotification } from '~/composables/useAppNotification'
import { formatDate, formatShortDuration } from '~/utils/activity'

const {
  activities,
  getElapsedSeconds,
  profile,
  serverNow,
  today,
  workScheduleExceptions,
  workSchedulePeriods
} = useActivityTimer()
const { categoryBreakdown, exportRows, summarizeWorkSchedule, toStandupText } = useReports()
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
const { showNotification } = useAppNotification()
const invalidCustomRange = computed(() => period.value === 'custom' && customEnd.value < customStart.value)

watch([period, customStart, customEnd], () => {
  if (invalidCustomRange.value) showNotification('Tanggal akhir harus sama atau setelah tanggal awal.', 'error')
})
watch(actionMessage, (message) => {
  if (message) showNotification(message, 'success')
}, { flush: 'sync' })
watch(actionError, (message) => {
  if (message) showNotification(message, 'error')
}, { flush: 'sync' })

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
const scheduleRangeEnd = computed(() => rangeEnd.value > today.value ? today.value : rangeEnd.value)
const schedulePeriodDescription = computed(() =>
  rangeEnd.value > today.value ? 'hari kerja sampai hari ini' : 'hari kerja dalam periode'
)

const reportActivities = computed(() =>
  activities.value
    .filter((activity) => activity.activity_date >= rangeStart.value && activity.activity_date <= rangeEnd.value)
    .map((activity) => ({
      ...activity,
      total_duration_seconds: getElapsedSeconds(activity)
    }))
)
const breakdown = computed(() => categoryBreakdown(reportActivities.value))
const hasWorkSchedule = computed(() => Boolean(
  workSchedulePeriods.value.length
  || (
    profile.value
    && Array.isArray(profile.value.work_days)
    && profile.value.work_days.length
    && Number.isInteger(profile.value.scheduled_work_minutes)
    && Number.isInteger(profile.value.scheduled_break_minutes)
  )
))
const workScheduleSummary = computed(() => summarizeWorkSchedule(
  rangeStart.value,
  scheduleRangeEnd.value,
  workSchedulePeriods.value,
  workScheduleExceptions.value,
  profile.value
))
const totalSeconds = computed(() =>
  reportActivities.value.reduce((sum, activity) => sum + activity.total_duration_seconds, 0)
)
const timeSummary = computed(() => {
  const scheduledWorkdayCount = workScheduleSummary.value.scheduledWorkdayCount
  const scheduledWorkSeconds = workScheduleSummary.value.scheduledWorkSeconds
  const scheduledBreakSeconds = workScheduleSummary.value.scheduledBreakSeconds
  const recordedActivitySeconds = totalSeconds.value
  const supportAndBreakSeconds = Math.max(0, scheduledWorkSeconds - recordedActivitySeconds)
  const recordedActivityPercentage = scheduledWorkSeconds
    ? Math.min(100, Math.round((recordedActivitySeconds / scheduledWorkSeconds) * 100))
    : 0

  return {
    scheduledWorkdayCount,
    scheduledWorkSeconds,
    recordedActivitySeconds,
    supportAndBreakSeconds,
    scheduledBreakSeconds,
    recordedActivityPercentage,
    supportAndBreakPercentage: scheduledWorkSeconds ? 100 - recordedActivityPercentage : 0,
    overtimeSeconds: Math.max(0, recordedActivitySeconds - scheduledWorkSeconds),
    exceptionDayCount: workScheduleSummary.value.exceptionDayCount
  }
})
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

function downloadFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

function toExcelLocalDateTime(value: Date) {
  return new Date(Date.UTC(
    value.getFullYear(),
    value.getMonth(),
    value.getDate(),
    value.getHours(),
    value.getMinutes(),
    value.getSeconds(),
    value.getMilliseconds()
  ))
}

function setPeriod(value: ReportPeriod) {
  period.value = value
}

async function downloadExcel() {
  actionError.value = ''
  actionMessage.value = ''

  try {
    const ExcelJS = await import('exceljs')
    const workbook = new ExcelJS.Workbook()
    workbook.creator = 'Andri Digital'
    workbook.title = 'GasCatet - Rekap Aktivitas'
    workbook.subject = `Laporan aktivitas ${periodLabel.value}`

    const worksheet = workbook.addWorksheet('Rekap Aktivitas', {
      views: [{ state: 'frozen', ySplit: 8, topLeftCell: 'A9' }]
    })
    worksheet.columns = [
      { width: 29 },
      { width: 32 },
      { width: 24 },
      { width: 20 },
      { width: 19 },
      { width: 18 },
      { width: 13 },
      { width: 14 },
      { width: 18 },
      { width: 27 },
      { width: 29 },
      { width: 36 },
      { width: 36 }
    ]

    const navy = 'FF223A5E'
    const blue = 'FF355982'
    const paleBlue = 'FFE6F0FA'
    const borderBlue = 'FFD0E1F2'
    const white = 'FFFFFFFF'

    worksheet.mergeCells('A1:M1')
    worksheet.getCell('A1').value = 'GasCatet - Rekap Aktivitas'
    worksheet.getCell('A1').font = { name: 'Aptos Display', size: 18, bold: true, color: { argb: white } }
    worksheet.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: navy } }
    worksheet.getCell('A1').alignment = { vertical: 'middle' }
    worksheet.getRow(1).height = 34

    worksheet.mergeCells('A2:M2')
    worksheet.getCell('A2').value = 'Part of Andri Digital'
    worksheet.getCell('A2').font = { name: 'Aptos', size: 11, bold: true, color: { argb: blue } }
    worksheet.getCell('A2').alignment = { vertical: 'middle' }
    worksheet.getRow(2).height = 22

    worksheet.getCell('A3').value = 'Periode laporan'
    worksheet.getCell('A3').font = { bold: true, color: { argb: navy } }
    worksheet.mergeCells('B3:M3')
    worksheet.getCell('B3').value = periodLabel.value
    worksheet.getCell('B3').font = { color: { argb: blue } }

    worksheet.mergeCells('A4:M4')
    worksheet.getCell('A4').value = 'Persentase mengikuti jadwal kerja yang berlaku pada tiap tanggal. Cuti, libur, dan jam khusus menyesuaikan target. Waktu Pendukung & Jeda adalah estimasi opsional; istirahat terjadwal tidak termasuk jam kerja efektif.'
    worksheet.getCell('A4').font = { size: 9, italic: true, color: { argb: blue } }

    const summaryCards = [
      { first: 1, last: 3, label: `JAM KERJA EFEKTIF · ${timeSummary.value.scheduledWorkdayCount} HARI`, value: timeSummary.value.scheduledWorkSeconds / 86400 },
      { first: 4, last: 6, label: `AKTIVITAS TERCATAT · ${timeSummary.value.recordedActivityPercentage}%`, value: Math.min(timeSummary.value.recordedActivitySeconds, timeSummary.value.scheduledWorkSeconds) / 86400 },
      { first: 7, last: 9, label: `PENDUKUNG & JEDA (ESTIMASI) · ${timeSummary.value.supportAndBreakPercentage}%`, value: timeSummary.value.supportAndBreakSeconds / 86400 },
      { first: 10, last: 13, label: 'ISTIRAHAT TERJADWAL', value: timeSummary.value.scheduledBreakSeconds / 86400 }
    ]

    for (const card of summaryCards) {
      const start = String.fromCharCode(64 + card.first)
      const end = String.fromCharCode(64 + card.last)
      worksheet.mergeCells(`${start}5:${end}5`)
      worksheet.mergeCells(`${start}6:${end}6`)
      worksheet.getCell(`${start}5`).value = card.label
      worksheet.getCell(`${start}6`).value = card.value

      for (let column = card.first; column <= card.last; column += 1) {
        for (const rowNumber of [5, 6]) {
          worksheet.getCell(rowNumber, column).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: paleBlue } }
        }
      }

      worksheet.getCell(`${start}5`).font = { size: 9, bold: true, color: { argb: blue } }
      worksheet.getCell(`${start}5`).alignment = { horizontal: 'center', vertical: 'middle' }
      worksheet.getCell(`${start}6`).font = { size: 15, bold: true, color: { argb: navy } }
      worksheet.getCell(`${start}6`).alignment = { horizontal: 'center', vertical: 'middle' }
      worksheet.getCell(`${start}6`).numFmt = '[h]" jam "mm" menit "ss" detik"'
    }
    worksheet.getRow(5).height = 20
    worksheet.getRow(6).height = 28

    const headers = [
      'Tanggal',
      'Aktivitas',
      'Kategori',
      'Area',
      'Status',
      'Output',
      'Sesi ke-',
      'Mulai pukul',
      'Selesai pukul',
      'Durasi sesi',
      'Total durasi aktivitas',
      'Catatan',
      'Kendala'
    ]
    worksheet.mergeCells('A7:M7')
    worksheet.getCell('A7').value = `${completedCount.value} aktivitas selesai · ${reportActivities.value.filter((activity) => activity.status === 'in_progress').length} sedang berjalan · ${reportActivities.value.filter((activity) => activity.status === 'on_hold').length} tertunda`
    worksheet.getCell('A7').font = { size: 10, color: { argb: blue } }
    if (timeSummary.value.overtimeSeconds) {
      worksheet.getCell('A7').value += ` · Aktivitas melebihi jadwal ${formatShortDuration(timeSummary.value.overtimeSeconds)}`
    }
    const headerRow = worksheet.addRow([])
    headers.forEach((header, index) => {
      headerRow.getCell(index + 1).value = header
    })
    headerRow.height = 34
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: white } }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: navy } }
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    })

    const rows = exportRows(reportActivities.value, serverNow.value)
    const durationFormat = '[h]" jam "mm" menit "ss" detik"'
    for (const [index, item] of rows.entries()) {
      const row = worksheet.addRow([
        item.activityDate,
        item.title,
        item.category,
        item.area,
        item.status,
        item.output,
        item.sessionNumber,
        item.startedAt ? toExcelLocalDateTime(item.startedAt) : null,
        item.endedAt
          ? toExcelLocalDateTime(item.endedAt)
          : item.startedAt
            ? 'Masih berjalan'
            : '',
        item.durationSeconds / 86400,
        item.totalDurationSeconds / 86400,
        item.notes,
        item.blockerNote
      ])
      row.height = 30
      row.eachCell((cell) => {
        cell.border = { bottom: { style: 'thin', color: { argb: borderBlue } } }
        cell.alignment = { vertical: 'middle', wrapText: true }
        if (index % 2 === 1) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF7FAFD' } }
        }
      })
      row.getCell(1).numFmt = '[$-421]dddd, dd mmmm yyyy'
      row.getCell(7).alignment = { horizontal: 'center', vertical: 'middle' }
      row.getCell(8).numFmt = 'hh:mm'
      if (item.endedAt) row.getCell(9).numFmt = 'hh:mm'
      row.getCell(10).numFmt = durationFormat
      row.getCell(11).numFmt = durationFormat
      row.getCell(10).alignment = { horizontal: 'center', vertical: 'middle' }
      row.getCell(11).alignment = { horizontal: 'center', vertical: 'middle' }

      const statusCell = row.getCell(5)
      statusCell.font = { bold: true, color: { argb: item.status === 'Selesai' ? navy : blue } }
      statusCell.alignment = { horizontal: 'center', vertical: 'middle' }
    }

    const lastDataRow = 8 + rows.length
    worksheet.autoFilter = `A8:M${Math.max(8, lastDataRow)}`
    worksheet.getColumn(12).alignment = { vertical: 'top', wrapText: true }
    worksheet.getColumn(13).alignment = { vertical: 'top', wrapText: true }

    const buffer = await workbook.xlsx.writeBuffer()
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    })
    downloadFile(blob, `gascatet-rekap-${rangeStart.value}-${rangeEnd.value}-by-andri-digital.xlsx`)
    actionMessage.value = 'Laporan Excel berhasil diunduh.'
  } catch (error) {
    console.error('[reports] Failed to generate Excel report', error)
    actionError.value = 'Laporan Excel belum berhasil dibuat. Periksa kembali lalu coba unduh.'
  }
}

async function copyStandup() {
  actionError.value = ''
  actionMessage.value = ''

  try {
    await navigator.clipboard.writeText(toStandupText(reportActivities.value, periodLabel.value))
    actionMessage.value = 'Rekap berhasil disalin.'
  } catch {
    actionError.value = 'Clipboard tidak tersedia. Izinkan akses clipboard lalu coba lagi.'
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
        <Button class="rounded-full bg-[#223A5E] hover:bg-[#355982]" @click="downloadExcel">
          <Download class="size-4" />
          Unduh Excel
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
    <Card v-if="hasWorkSchedule && profile" class="rounded-3xl border-[#D0E1F2] bg-white shadow-sm">
      <CardHeader class="pb-3">
        <CardTitle class="text-base text-[#223A5E]">Pembagian waktu kerja</CardTitle>
        <CardDescription class="mt-1">
          Jadwal mengikuti periode yang berlaku pada tiap tanggal
          · {{ timeSummary.scheduledWorkdayCount }} {{ schedulePeriodDescription }}
          <template v-if="timeSummary.exceptionDayCount">
            · {{ timeSummary.exceptionDayCount }} hari cuti/libur/khusus
          </template>
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div v-if="!timeSummary.scheduledWorkdayCount" class="rounded-2xl bg-[#F3F8FD] px-4 py-5 text-sm text-[#4D79A8]">
          Tidak ada hari kerja terjadwal pada periode ini. Sesuaikan hari kerja di
          <NuxtLink to="/settings" class="font-semibold text-[#223A5E] underline underline-offset-2">Pengaturan profil</NuxtLink>.
        </div>
        <template v-else>
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="rounded-2xl bg-[#F3F8FD] p-4">
              <div class="flex items-start justify-between gap-3">
                <p class="text-sm font-semibold text-[#223A5E]">Aktivitas tercatat</p>
                <p class="shrink-0 text-sm font-bold tabular-nums text-[#223A5E]">
                  {{ formatShortDuration(Math.min(timeSummary.recordedActivitySeconds, timeSummary.scheduledWorkSeconds)) }}
                  · {{ timeSummary.recordedActivityPercentage }}%
                </p>
              </div>
              <div
                class="mt-3 h-2.5 overflow-hidden rounded-full bg-[#D0E1F2]"
                role="progressbar"
                :aria-valuenow="timeSummary.recordedActivityPercentage"
                aria-valuemin="0"
                aria-valuemax="100"
                aria-label="Persentase aktivitas tercatat"
              >
                <div class="h-full rounded-full bg-[#355982] transition-all" :style="{ width: `${timeSummary.recordedActivityPercentage}%` }" />
              </div>
            </div>
            <div class="rounded-2xl bg-[#F3F8FD] p-4">
              <div class="flex items-start justify-between gap-3">
                <p class="text-sm font-semibold text-[#223A5E]">Waktu Pendukung & Jeda <span class="font-normal text-[#6E9ECC]">(estimasi)</span></p>
                <p class="shrink-0 text-sm font-bold tabular-nums text-[#223A5E]">
                  {{ formatShortDuration(timeSummary.supportAndBreakSeconds) }}
                  · {{ timeSummary.supportAndBreakPercentage }}%
                </p>
              </div>
              <div
                class="mt-3 h-2.5 overflow-hidden rounded-full bg-[#D0E1F2]"
                role="progressbar"
                :aria-valuenow="timeSummary.supportAndBreakPercentage"
                aria-valuemin="0"
                aria-valuemax="100"
                aria-label="Persentase estimasi waktu pendukung dan jeda"
              >
                <div class="h-full rounded-full bg-[#6E9ECC] transition-all" :style="{ width: `${timeSummary.supportAndBreakPercentage}%` }" />
              </div>
            </div>
          </div>
          <p class="mt-4 text-xs leading-relaxed text-[#4D79A8]">
            Persentase memakai jam kerja efektif terjadwal dan tidak menghitung istirahat terjadwal
            ({{ formatShortDuration(timeSummary.scheduledBreakSeconds) }}). Waktu Pendukung & Jeda adalah estimasi selisih;
            dapat mencakup briefing, koordinasi, persiapan, pemulihan, dan kebutuhan pribadi. Pencatatan bersifat opsional.
            Pada periode yang masih berjalan, angka ini sementara.
          </p>
          <p v-if="timeSummary.overtimeSeconds" class="mt-2 text-xs font-medium text-[#355982]">
            Aktivitas tercatat melebihi jam kerja terjadwal sebanyak {{ formatShortDuration(timeSummary.overtimeSeconds) }}.
          </p>
        </template>
      </CardContent>
    </Card>
    <Card v-else-if="profile" class="rounded-3xl border-[#D0E1F2] bg-white shadow-sm">
      <CardContent class="p-5 text-sm text-[#4D79A8]">
        Kolom jadwal kerja belum tersedia. Terapkan migrasi
        <code class="rounded bg-[#F3F8FD] px-1">011_work_schedule.sql</code>
        lalu atur jadwal di
        <NuxtLink to="/settings" class="font-semibold text-[#223A5E] underline underline-offset-2">Pengaturan profil</NuxtLink>.
      </CardContent>
    </Card>
    <Card v-else class="rounded-3xl border-[#D0E1F2] bg-white shadow-sm">
      <CardContent class="p-5 text-sm text-[#4D79A8]">
        Atur jam kerja efektif di
        <NuxtLink to="/settings" class="font-semibold text-[#223A5E] underline underline-offset-2">Pengaturan profil</NuxtLink>
        untuk melihat pembagian waktu.
      </CardContent>
    </Card>

    <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <Card class="rounded-3xl border-[#D0E1F2] bg-white shadow-sm">
        <CardContent class="p-5">
          <p class="text-sm text-[#4D79A8]">Durasi aktivitas tercatat</p>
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
