import type { RealtimeChannel } from '@supabase/supabase-js'
import type { ActivityWithSessions, Database, Profile } from '~/types/database'

export function useSupervisorMonitor() {
  const supabase = useSupabaseClient<Database>()
  const { serverNow, today } = useActivityTimer()

  const profiles = ref<Profile[]>([])
  const activities = ref<ActivityWithSessions[]>([])
  const loading = ref(false)
  const errorMessage = ref('')

  let channel: RealtimeChannel | undefined
  let refreshTimer: ReturnType<typeof setTimeout> | undefined
  let mounted = false
  let refreshRequestId = 0

  async function refresh() {
    const requestId = ++refreshRequestId
    loading.value = true
    errorMessage.value = ''

    try {
      const [profileResult, activityResult] = await Promise.all([
        supabase
          .from('profiles')
          .select('*')
          .order('full_name', { ascending: true }),
        supabase
          .from('activities')
          .select('*, activity_sessions(*)')
          .or(`status.eq.in_progress,status.eq.on_hold,activity_date.eq.${today.value}`)
          .order('activity_date', { ascending: false })
          .order('created_at', { ascending: false })
      ])

      if (profileResult.error) {
        throw new Error(`Gagal memuat daftar anggota: ${profileResult.error.message}`)
      }
      if (activityResult.error) {
        throw new Error(`Gagal memuat aktivitas: ${activityResult.error.message}`)
      }
      if (requestId !== refreshRequestId) return

      profiles.value = profileResult.data
      activities.value = activityResult.data
    } catch (error) {
      if (requestId === refreshRequestId) {
        console.error('[supervisor] Failed to refresh monitor data', error)
        errorMessage.value = error instanceof Error ? error.message : 'Gagal memuat pantauan aktivitas.'
      }
    } finally {
      if (requestId === refreshRequestId) loading.value = false
    }
  }

  function scheduleRefresh() {
    if (refreshTimer) clearTimeout(refreshTimer)
    refreshTimer = setTimeout(() => void refresh(), 150)
  }

  onMounted(() => {
    mounted = true

    channel = supabase
      .channel(`supervisor-monitor-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'activities'
      }, scheduleRefresh)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'activity_sessions'
      }, scheduleRefresh)
      .subscribe()

    void refresh()
  })

  onScopeDispose(() => {
    mounted = false
    if (refreshTimer) clearTimeout(refreshTimer)
    if (channel) void supabase.removeChannel(channel)
  })

  return {
    profiles,
    activities,
    loading,
    errorMessage,
    serverNow,
    today,
    refresh
  }
}
