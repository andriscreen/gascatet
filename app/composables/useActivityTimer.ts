import type { RealtimeChannel } from '@supabase/supabase-js'
import type {
  ActivityCategory,
  ActivityPreset,
  ActivityStatus,
  ActivityWithSessions,
  Database,
  Profile,
  WorkScheduleException,
  WorkScheduleExceptionKind,
  WorkSchedulePeriod
} from '~/types/database'

interface ActivityDraft {
  title: string
  category: ActivityCategory
  target_area: string
  quantity?: number | null
  unit?: string
  preset_id?: string | null
}

function localDateKey(date: Date) {
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 10)
}

function messageFromError(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = error.message
    if (typeof message === 'string' && message.length > 0) return message
  }
  return 'Terjadi kesalahan yang tidak diketahui.'
}

let channelSequence = 0
const activityTimerInstances = new WeakMap<object, ReturnType<typeof createActivityTimer>>()

export function useActivityTimer() {
  const nuxtApp = useNuxtApp()
  const existing = activityTimerInstances.get(nuxtApp)
  if (existing) return existing

  const timer = createActivityTimer()
  activityTimerInstances.set(nuxtApp, timer)
  return timer
}

function createActivityTimer() {
  const supabase = useSupabaseClient<Database>()
  const user = useSupabaseUser()
  const userId = computed(() => user.value?.sub ?? null)
  const activities = useState<ActivityWithSessions[]>('activity-timer-activities', () => [])
  const presets = useState<ActivityPreset[]>('activity-timer-presets', () => [])
  const profile = useState<Profile | null>('activity-timer-profile', () => null)
  const workSchedulePeriods = useState<WorkSchedulePeriod[]>('activity-timer-work-schedule-periods', () => [])
  const workScheduleExceptions = useState<WorkScheduleException[]>('activity-timer-work-schedule-exceptions', () => [])
  const now = useState<number>('activity-timer-now', () => Date.now())
  const serverClockOffset = useState<number>('activity-timer-server-clock-offset', () => 0)
  const loading = useState('activity-timer-loading', () => false)
  const busy = useState('activity-timer-busy', () => false)
  const errorMessage = useState('activity-timer-error', () => '')
  let refreshRequestId = 0
  const serverNow = computed(() => now.value + serverClockOffset.value)
  const today = computed(() => localDateKey(new Date(now.value)))

  const todaysActivities = computed(() =>
    activities.value.filter((activity) => activity.activity_date === today.value)
  )
  const activeActivity = computed(() =>
    todaysActivities.value.find((activity) => activity.status === 'in_progress') ?? null
  )
  const onHoldActivities = computed(() =>
    todaysActivities.value.filter((activity) => activity.status === 'on_hold')
  )
  const completedActivities = computed(() =>
    todaysActivities.value.filter((activity) => activity.status === 'done')
  )
  const totalSecondsToday = computed(() =>
    todaysActivities.value.reduce((sum, activity) => sum + getElapsedSeconds(activity), 0)
  )

  function getElapsedSeconds(activity: ActivityWithSessions) {
    return activity.activity_sessions.reduce((sum, session) => {
      if (session.ended_at) return sum + session.duration_seconds
      return sum + Math.max(0, Math.floor((serverNow.value - new Date(session.started_at).getTime()) / 1000))
    }, 0)
  }

  function getActiveSession(activity: ActivityWithSessions) {
    return activity.activity_sessions.find((session) => !session.ended_at) ?? null
  }

  async function refresh() {
    const currentUserId = userId.value
    if (!currentUserId) return false

    const requestId = ++refreshRequestId
    loading.value = true
    errorMessage.value = ''

    try {
      const serverTimeRequest = (async () => {
        const requestStartedAt = Date.now()
        const result = await supabase.rpc('get_server_time')
        return {
          ...result,
          requestStartedAt,
          responseReceivedAt: Date.now()
        }
      })()

      const [activityResult, presetResult, profileResult, clockResult, schedulePeriodResult, scheduleExceptionResult] = await Promise.all([
        supabase
          .from('activities')
          .select('*, activity_sessions(*)')
          .eq('user_id', currentUserId)
          .order('activity_date', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase
          .from('activity_presets')
          .select('*')
          .eq('user_id', currentUserId)
          .eq('is_active', true)
          .order('sort_order', { ascending: true }),
        supabase
          .from('profiles')
          .select('*')
          .eq('id', currentUserId)
          .maybeSingle(),
        serverTimeRequest,
        supabase
          .from('work_schedule_periods')
          .select('*')
          .eq('user_id', currentUserId)
          .order('effective_from', { ascending: false }),
        supabase
          .from('work_schedule_exceptions')
          .select('*')
          .eq('user_id', currentUserId)
          .order('exception_date', { ascending: false })
      ])

      if (activityResult.error) {
        throw new Error(`Gagal memuat aktivitas: ${activityResult.error.message}`)
      }
      if (clockResult.error) {
        throw new Error(`Gagal menyinkronkan waktu server: ${clockResult.error.message}`)
      }
      if (presetResult.error) {
        throw new Error(`Gagal memuat preset: ${presetResult.error.message}`)
      }
      if (profileResult.error) {
        throw new Error(`Gagal memuat profil: ${profileResult.error.message}`)
      }
      if (schedulePeriodResult.error) {
        throw new Error(`Gagal memuat jadwal kerja: ${schedulePeriodResult.error.message}`)
      }
      if (scheduleExceptionResult.error) {
        throw new Error(`Gagal memuat pengecualian hari: ${scheduleExceptionResult.error.message}`)
      }

      const serverTimestamp = Date.parse(clockResult.data)
      if (!Number.isFinite(serverTimestamp)) {
        throw new Error('Waktu server tidak valid.')
      }
      if (userId.value !== currentUserId || requestId !== refreshRequestId) return false

      serverClockOffset.value = serverTimestamp
        - (clockResult.requestStartedAt + clockResult.responseReceivedAt) / 2

      activities.value = activityResult.data
      presets.value = presetResult.data
      profile.value = profileResult.data
      workSchedulePeriods.value = schedulePeriodResult.data
      workScheduleExceptions.value = scheduleExceptionResult.data
      return true
    } catch (error) {
      if (userId.value === currentUserId && requestId === refreshRequestId) {
        errorMessage.value = messageFromError(error)
      }
      return false
    } finally {
      if (requestId === refreshRequestId) loading.value = false
    }
  }

  async function runMutation(
    request: () => PromiseLike<{ error: { message: string } | null }>
  ) {
    if (busy.value) return false

    busy.value = true
    errorMessage.value = ''

    try {
      const result = await request()
      if (result.error) throw new Error(result.error.message)
      void refresh()
      return true
    } catch (error) {
      errorMessage.value = messageFromError(error)
      return false
    } finally {
      busy.value = false
    }
  }

  function startActivity(draft: ActivityDraft) {
    if (!userId.value) {
      errorMessage.value = 'Sesi login tidak ditemukan. Silakan masuk kembali.'
      return Promise.resolve(false)
    }

    return runMutation(() => supabase.rpc('start_activity', {
      p_title: draft.title,
      p_category: draft.category,
      p_target_area: draft.target_area,
      p_quantity: draft.quantity ?? null,
      p_unit: draft.unit ?? 'sesi',
      p_preset_id: draft.preset_id ?? null,
      p_activity_date: today.value
    }))
  }

  function resumeActivity(activityId: string) {
    return runMutation(() => supabase.rpc('resume_activity', { p_activity_id: activityId }))
  }

  function pauseActivity(activityId: string) {
    return runMutation(() => supabase.rpc('pause_activity', { p_activity_id: activityId }))
  }

  function completeActivity(activityId: string, quantity?: number | null, unit?: string) {
    return runMutation(() => supabase.rpc('complete_activity', {
      p_activity_id: activityId,
      p_quantity: quantity ?? null,
      p_unit: unit ?? null
    }))
  }

  function addManualActivity(input: {
    title: string
    category: ActivityCategory
    target_area: string
    started_at: string
    ended_at: string
    quantity?: number | null
    unit?: string
    notes?: string
    blocker_note?: string
  }) {
    return runMutation(() => supabase.rpc('add_manual_activity', {
      p_title: input.title,
      p_category: input.category,
      p_target_area: input.target_area,
      p_started_at: input.started_at,
      p_ended_at: input.ended_at,
      p_quantity: input.quantity ?? null,
      p_unit: input.unit ?? 'sesi',
      p_notes: input.notes ?? '',
      p_blocker_note: input.blocker_note ?? '',
      p_activity_date: input.started_at.slice(0, 10)
    }))
  }

  function updateSessionTime(sessionId: string, startedAt: string, endedAt: string) {
    return runMutation(() => supabase.rpc('update_activity_session_time', {
      p_session_id: sessionId,
      p_started_at: startedAt,
      p_ended_at: endedAt,
      p_activity_date: localDateKey(new Date(startedAt))
    }))
  }

  async function saveProfile(input: Pick<Profile, 'full_name' | 'role_title' | 'work_area'>) {
    const currentUserId = userId.value
    if (!currentUserId || busy.value) return false

    busy.value = true
    errorMessage.value = ''

    try {
      const { error } = await supabase
        .from('profiles')
        .upsert({ id: currentUserId, ...input })
      if (error) throw error
      return await refresh()
    } catch (error) {
      errorMessage.value = messageFromError(error)
      return false
    } finally {
      busy.value = false
    }
  }

  function saveWorkSchedule(input: {
    effective_from: string
    scheduled_break_minutes: number
    weekday_work_minutes: number[]
  }) {
    return runMutation(() => supabase.rpc('save_work_schedule', {
      p_effective_from: input.effective_from,
      p_scheduled_break_minutes: input.scheduled_break_minutes,
      p_weekday_minutes: input.weekday_work_minutes
    }))
  }

  function deleteWorkSchedulePeriod(periodId: string) {
    return runMutation(() => supabase.rpc('delete_work_schedule_period', {
      p_period_id: periodId
    }))
  }

  function saveWorkScheduleException(input: {
    exception_date: string
    kind: WorkScheduleExceptionKind
    scheduled_work_minutes: number
    scheduled_break_minutes: number
    note: string
  }) {
    const currentUserId = userId.value
    if (!currentUserId || busy.value) return Promise.resolve(false)

    return runMutation(() => supabase
      .from('work_schedule_exceptions')
      .upsert({
        user_id: currentUserId,
        ...input
      }, { onConflict: 'user_id,exception_date' }))
  }

  function deleteWorkScheduleException(exceptionId: string) {
    return runMutation(() => supabase
      .from('work_schedule_exceptions')
      .delete()
      .eq('id', exceptionId))
  }

  async function createPreset(input: Pick<ActivityPreset, 'title' | 'category' | 'default_area' | 'default_unit' | 'icon'>) {
    const currentUserId = userId.value
    if (!currentUserId || busy.value) return false

    busy.value = true
    errorMessage.value = ''

    try {
      const { error } = await supabase.from('activity_presets').insert({
        ...input,
        user_id: currentUserId,
        sort_order: Math.max(0, ...presets.value.map((preset) => preset.sort_order)) + 1
      })
      if (error) throw error
      return await refresh()
    } catch (error) {
      errorMessage.value = messageFromError(error)
      return false
    } finally {
      busy.value = false
    }
  }

  async function updatePreset(
    presetId: string,
    input: Pick<ActivityPreset, 'title' | 'category' | 'default_area' | 'default_unit' | 'icon'>
  ) {
    if (busy.value) return false

    busy.value = true
    errorMessage.value = ''

    try {
      const { error } = await supabase.from('activity_presets').update(input).eq('id', presetId)
      if (error) throw error
      return await refresh()
    } catch (error) {
      errorMessage.value = messageFromError(error)
      return false
    } finally {
      busy.value = false
    }
  }

  function movePreset(presetId: string, direction: 'up' | 'down') {
    return runMutation(() => supabase.rpc('reorder_activity_preset', {
      p_preset_id: presetId,
      p_direction: direction
    }))
  }

  async function deletePreset(presetId: string) {
    if (busy.value) return false

    busy.value = true
    errorMessage.value = ''

    try {
      const { error } = await supabase.from('activity_presets').delete().eq('id', presetId)
      if (error) throw error
      return await refresh()
    } catch (error) {
      errorMessage.value = messageFromError(error)
      return false
    } finally {
      busy.value = false
    }
  }

  let channel: RealtimeChannel | undefined
  let refreshTimer: ReturnType<typeof setTimeout> | undefined
  let clockTimer: ReturnType<typeof setInterval> | undefined
  let mounted = false
  let subscribedUserId: string | null | undefined

  function scheduleRefresh() {
    if (refreshTimer) clearTimeout(refreshTimer)
    refreshTimer = setTimeout(() => void refresh(), 150)
  }

  function syncUser(currentUserId: string | null) {
    if (subscribedUserId === currentUserId) return
    subscribedUserId = currentUserId

    if (channel) {
      void supabase.removeChannel(channel)
      channel = undefined
    }
    if (refreshTimer) {
      clearTimeout(refreshTimer)
      refreshTimer = undefined
    }

    if (!currentUserId) {
      refreshRequestId += 1
      activities.value = []
      presets.value = []
      profile.value = null
      workSchedulePeriods.value = []
      workScheduleExceptions.value = []
      loading.value = false
      errorMessage.value = ''
      return
    }

    void refresh()
    channelSequence += 1
    channel = supabase
      .channel(`activity-feed-${currentUserId}-${channelSequence}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'activities',
        filter: `user_id=eq.${currentUserId}`
      }, scheduleRefresh)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'activity_sessions',
        filter: `user_id=eq.${currentUserId}`
      }, scheduleRefresh)
      .subscribe()
  }

  watch(userId, (currentUserId) => {
    if (mounted) syncUser(currentUserId)
  })

  onMounted(() => {
    mounted = true
    clockTimer = setInterval(() => {
      now.value = Date.now()
    }, 1000)
    syncUser(userId.value)
  })

  onScopeDispose(() => {
    if (clockTimer) clearInterval(clockTimer)
    if (refreshTimer) clearTimeout(refreshTimer)
    if (channel) void supabase.removeChannel(channel)
  })

  function statusLabel(status: ActivityStatus) {
    if (status === 'in_progress') return 'Sedang berjalan'
    if (status === 'on_hold') return 'Tertunda'
    return 'Selesai'
  }

  return {
    activities,
    presets,
    profile,
    workSchedulePeriods,
    workScheduleExceptions,
    now,
    serverNow,
    today,
    loading,
    busy,
    errorMessage,
    todaysActivities,
    activeActivity,
    onHoldActivities,
    completedActivities,
    totalSecondsToday,
    getElapsedSeconds,
    getActiveSession,
    refresh,
    startActivity,
    resumeActivity,
    pauseActivity,
    completeActivity,
    addManualActivity,
    updateSessionTime,
    saveProfile,
    saveWorkSchedule,
    deleteWorkSchedulePeriod,
    saveWorkScheduleException,
    deleteWorkScheduleException,
    createPreset,
    updatePreset,
    movePreset,
    deletePreset,
    statusLabel
  }
}
