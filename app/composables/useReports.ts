import type { ActivityCategory, ActivityWithSessions } from '~/types/database'

export interface CategoryReport {
  category: ActivityCategory
  seconds: number
  percentage: number
  tasks: number
}

export function useReports() {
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

  function toCsv(activities: ActivityWithSessions[]) {
    const rows = [
      ['Tanggal', 'Aktivitas', 'Kategori', 'Area', 'Status', 'Jumlah', 'Satuan', 'Durasi (detik)', 'Mulai', 'Selesai']
    ]

    for (const activity of activities) {
      for (const session of activity.activity_sessions) {
        rows.push([
          activity.activity_date,
          activity.title,
          activity.category,
          activity.target_area,
          activity.status,
          activity.quantity?.toString() ?? '',
          activity.unit,
          (session.ended_at
            ? session.duration_seconds
            : Math.max(0, Math.floor((Date.now() - new Date(session.started_at).getTime()) / 1000))
          ).toString(),
          session.started_at,
          session.ended_at ?? ''
        ])
      }
    }

    return rows.map((row) =>
      row.map((field) => `"${field.replaceAll('"', '""')}"`).join(',')
    ).join('\r\n')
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

  return { categoryBreakdown, toCsv, toStandupText }
}
