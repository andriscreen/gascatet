import type { ActivityCategory, ActivityWithSessions } from '~/types/database'

export interface CategoryReport {
  category: ActivityCategory
  seconds: number
  percentage: number
  tasks: number
}

export interface ReportExportRow {
  activityDate: Date
  title: string
  category: string
  area: string
  status: string
  output: string
  sessionNumber: number | null
  startedAt: Date | null
  endedAt: Date | null
  durationSeconds: number
  totalDurationSeconds: number
  notes: string
  blockerNote: string
}

export interface WorkTimeSummary {
  scheduledWorkdayCount: number
  scheduledWorkSeconds: number
  recordedActivitySeconds: number
  supportAndBreakSeconds: number
  scheduledBreakSeconds: number
  recordedActivityPercentage: number
  supportAndBreakPercentage: number
  overtimeSeconds: number
}

export function countScheduledWorkdays(startDate: string, endDate: string, workDays: number[]) {
  const start = new Date(`${startDate}T00:00:00Z`)
  const end = new Date(`${endDate}T00:00:00Z`)
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end < start) return 0

  const selectedDays = new Set(workDays.filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))
  const dayCount = Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1
  const fullWeeks = Math.floor(dayCount / 7)
  const remainder = dayCount % 7
  let count = fullWeeks * selectedDays.size

  for (let index = 0; index < remainder; index += 1) {
    if (selectedDays.has((start.getUTCDay() + index) % 7)) count += 1
  }

  return count
}

function formatDurationLabel(seconds: number) {
  const total = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const remainder = total % 60
  const parts: string[] = []
  if (hours) parts.push(`${hours} jam`)
  if (minutes) parts.push(`${minutes} menit`)
  if (remainder || !parts.length) parts.push(`${remainder} detik`)
  return parts.join(' ')
}

export function useReports() {
  function exportRows(activities: ActivityWithSessions[], currentTime: number): ReportExportRow[] {
    return activities.flatMap<ReportExportRow>((activity) => {
      const sessions = [...activity.activity_sessions].sort((a, b) =>
        new Date(a.started_at).getTime() - new Date(b.started_at).getTime()
      )
      const status = activity.status === 'in_progress'
        ? 'Sedang berjalan'
        : activity.status === 'on_hold'
          ? 'Tertunda'
          : 'Selesai'
      const base = {
        activityDate: new Date(`${activity.activity_date}T12:00:00`),
        title: activity.title,
        category: activity.category,
        area: activity.target_area,
        status,
        output: activity.quantity === null ? '' : `${activity.quantity} ${activity.unit}`,
        totalDurationSeconds: activity.total_duration_seconds,
        notes: activity.notes ?? '',
        blockerNote: activity.blocker_note ?? ''
      }

      if (!sessions.length) {
        return [{
          ...base,
          sessionNumber: null,
          startedAt: null,
          endedAt: null,
          durationSeconds: 0
        }]
      }

      return sessions.map((session, index) => ({
        ...base,
        sessionNumber: index + 1,
        startedAt: new Date(session.started_at),
        endedAt: session.ended_at ? new Date(session.ended_at) : null,
        durationSeconds: session.ended_at
          ? session.duration_seconds
          : Math.max(0, Math.floor((currentTime - new Date(session.started_at).getTime()) / 1000))
      }))
    })
  }

  function categoryBreakdown(activities: ActivityWithSessions[]): CategoryReport[] {
    const totals = new Map<ActivityCategory, { seconds: number; tasks: number }>()

    for (const activity of activities) {
      const current = totals.get(activity.category) ?? { seconds: 0, tasks: 0 }
      current.seconds += activity.total_duration_seconds
      current.tasks += 1
      totals.set(activity.category, current)
    }

    const allSeconds = [...totals.values()].reduce((sum, value) => sum + value.seconds, 0)

    return [...totals.entries()]
      .map(([category, value]) => ({
        category,
        seconds: value.seconds,
        tasks: value.tasks,
        percentage: allSeconds ? Math.round((value.seconds / allSeconds) * 100) : 0
      }))
      .sort((a, b) => b.seconds - a.seconds)
  }

  function toCsv(
    activities: ActivityWithSessions[],
    currentTime: number,
    periodLabel: string,
    timeSummary: WorkTimeSummary
  ) {
    const formatDate = (date: Date) => new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(date)
    const formatTime = (date: Date) => new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).format(date)
    const recordedActivitySeconds = Math.min(
      timeSummary.recordedActivitySeconds,
      timeSummary.scheduledWorkSeconds
    )
    const completedCount = activities.filter((activity) => activity.status === 'done').length
    const inProgressCount = activities.filter((activity) => activity.status === 'in_progress').length
    const onHoldCount = activities.filter((activity) => activity.status === 'on_hold').length
    const rows = [
      ['GasCatet - Rekap Aktivitas'],
      ['Part of Andri Digital'],
      ['Periode laporan', periodLabel],
      [],
      ['RINGKASAN LAPORAN'],
      ['Metrik', 'Nilai', 'Persentase'],
      ['Hari kerja terjadwal', timeSummary.scheduledWorkdayCount.toString(), ''],
      ['Jam kerja efektif terjadwal', formatDurationLabel(timeSummary.scheduledWorkSeconds), ''],
      [
        'Aktivitas tercatat',
        formatDurationLabel(recordedActivitySeconds),
        `${timeSummary.recordedActivityPercentage}%`
      ],
      [
        'Waktu Pendukung & Jeda (estimasi)',
        formatDurationLabel(timeSummary.supportAndBreakSeconds),
        `${timeSummary.supportAndBreakPercentage}%`
      ],
      ['Istirahat terjadwal (di luar jam kerja)', formatDurationLabel(timeSummary.scheduledBreakSeconds), ''],
      ...(timeSummary.overtimeSeconds
        ? [['Aktivitas tercatat melebihi jadwal', formatDurationLabel(timeSummary.overtimeSeconds), '']]
        : []),
      ['Catatan', 'Persentase memakai jadwal kerja di profil. Waktu Pendukung & Jeda adalah estimasi dan dapat mencakup briefing, koordinasi, persiapan, pemulihan, serta kebutuhan pribadi. Pencatatan bersifat opsional.'],
      [],
      [`${completedCount} aktivitas selesai · ${inProgressCount} sedang berjalan · ${onHoldCount} tertunda`],
      [],
      [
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
    ]

    for (const item of exportRows(activities, currentTime)) {
      rows.push([
        formatDate(item.activityDate),
        item.title,
        item.category,
        item.area,
        item.status,
        item.output,
        item.sessionNumber?.toString() ?? '',
        item.startedAt ? formatTime(item.startedAt) : '',
        item.endedAt ? formatTime(item.endedAt) : item.startedAt ? 'Masih berjalan' : '',
        formatDurationLabel(item.durationSeconds),
        formatDurationLabel(item.totalDurationSeconds),
        item.notes,
        item.blockerNote
      ])
    }

    const encodeField = (field: string) => {
      const safeField = /^[\t\r\n ]*[=+\-@]/.test(field) ? `'${field}` : field
      return `"${safeField.replaceAll('"', '""')}"`
    }

    return [
      'sep=;',
      ...rows.map((row) => row.map(encodeField).join(';'))
    ].join('\r\n')
  }

  function toStandupText(activities: ActivityWithSessions[], dateLabel: string) {
    const completed = activities.filter((activity) => activity.status === 'done')
    const lines = [`Rekap aktivitas — ${dateLabel}`, '']

    if (!completed.length) {
      lines.push('Belum ada aktivitas yang diselesaikan.')
    } else {
      for (const activity of completed) {
        const duration = Math.floor(activity.total_duration_seconds / 60)
        const output = activity.quantity === null ? '' : ` · ${activity.quantity} ${activity.unit}`
        lines.push(`• ${activity.title} (${activity.category}) — ${duration} mnt${output}`)
        if (activity.blocker_note) lines.push(`  Kendala: ${activity.blocker_note}`)
      }
    }

    return lines.join('\n')
  }

  return { categoryBreakdown, countScheduledWorkdays, exportRows, toCsv, toStandupText }
}
