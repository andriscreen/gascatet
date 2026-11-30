import type { ActivityCategory } from '~/types/database'

export const activityCategories: ActivityCategory[] = [
  'Penerimaan Barang',
  'Penyiapan & Packing',
  'Distribusi',
  'Stock Opname',
  'Lainnya'
]

export function formatClock(value: string | Date, includeSeconds = false) {
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
    hour12: false
  }).format(new Date(value))
}

export function formatDate(value: string | Date, options: Intl.DateTimeFormatOptions = {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric'
}) {
  return new Intl.DateTimeFormat('id-ID', options).format(new Date(value))
}

export function formatDuration(seconds: number) {
  const safeSeconds = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(safeSeconds / 3600)
  const minutes = Math.floor((safeSeconds % 3600) / 60)
  const remainder = safeSeconds % 60

  return [hours, minutes, remainder].map((part) => part.toString().padStart(2, '0')).join(':')
}

export function formatShortDuration(seconds: number) {
  const safeSeconds = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(safeSeconds / 3600)
  const minutes = Math.floor((safeSeconds % 3600) / 60)

  if (hours) return `${hours}j ${minutes}m`
  if (minutes) return `${minutes}m`
  return `${safeSeconds}dtk`
}

export function formatSessionRange(start: string, end: string | null) {
  return `${formatClock(start)} – ${end ? formatClock(end) : 'Sekarang'}`
}
