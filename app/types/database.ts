export type ActivityStatus = 'in_progress' | 'on_hold' | 'done'

export type ActivityCategory =
  | 'Penerimaan Barang'
  | 'Penyiapan & Packing'
  | 'Distribusi'
  | 'Stock Opname'
  | 'Lainnya'

export type AppRole = 'user' | 'spv'

export type Profile = {
  id: string
  full_name: string
  role: AppRole
  role_title: string
  work_area: string
  scheduled_work_minutes: number
  scheduled_break_minutes: number
  work_days: number[]
  avatar_url: string | null
  created_at: string
  updated_at: string
}

export type ActivityPreset = {
  id: string
  user_id: string
  title: string
  category: ActivityCategory
  default_area: string
  default_unit: string
  icon: string
  sort_order: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export type WorkSchedulePeriod = {
  id: string
  user_id: string
  effective_from: string
  scheduled_work_minutes: number
  scheduled_break_minutes: number
  work_days: number[]
  weekday_work_minutes: number[]
  created_at: string
  updated_at: string
}

export type WorkScheduleExceptionKind = 'leave' | 'holiday' | 'custom'

export type WorkScheduleException = {
  id: string
  user_id: string
  exception_date: string
  kind: WorkScheduleExceptionKind
  scheduled_work_minutes: number
  scheduled_break_minutes: number
  note: string
  created_at: string
  updated_at: string
}

export type Activity = {
  id: string
  user_id: string
  preset_id: string | null
  title: string
  category: ActivityCategory
  target_area: string
  quantity: number | null
  unit: string
  status: ActivityStatus
  notes: string
  blocker_note: string
  total_duration_seconds: number
  activity_date: string
  started_at: string
  completed_at: string | null
  created_at: string
  updated_at: string
}

export type ActivitySession = {
  id: string
  activity_id: string
  user_id: string
  started_at: string
  ended_at: string | null
  duration_seconds: number
  session_note: string
  created_at: string
  updated_at: string
}

export type ActivityWithSessions = Activity & {
  activity_sessions: ActivitySession[]
}

type Relationship = {
  foreignKeyName: string
  columns: string[]
  isOneToOne: boolean
  referencedRelation: string
  referencedColumns: string[]
}

type Table<
  RowType extends Record<string, unknown>,
  InsertType extends Record<string, unknown>,
  UpdateType extends Record<string, unknown>,
  Relationships extends Relationship[] = []
> = {
  Row: RowType
  Insert: InsertType
  Update: UpdateType
  Relationships: Relationships
}

export interface Database {
  public: {
    Tables: {
      profiles: Table<Profile, Partial<Profile> & Pick<Profile, 'id'>, Partial<Profile>>
      work_schedule_periods: Table<
        WorkSchedulePeriod,
        Partial<WorkSchedulePeriod> & Pick<WorkSchedulePeriod, 'user_id' | 'effective_from'>,
        Partial<WorkSchedulePeriod>
      >
      work_schedule_exceptions: Table<
        WorkScheduleException,
        Partial<WorkScheduleException> & Pick<WorkScheduleException, 'user_id' | 'exception_date' | 'kind'>,
        Partial<WorkScheduleException>
      >
      activity_presets: Table<
        ActivityPreset,
        Partial<ActivityPreset> & Pick<ActivityPreset, 'user_id' | 'title'>,
        Partial<ActivityPreset>
      >
      activities: Table<
        Activity,
        Partial<Activity> & Pick<Activity, 'user_id' | 'title'>,
        Partial<Activity>,
        [{
          foreignKeyName: 'activities_preset_id_fkey'
          columns: ['preset_id']
          isOneToOne: false
          referencedRelation: 'activity_presets'
          referencedColumns: ['id']
        }]
      >
      activity_sessions: Table<
        ActivitySession,
        Partial<ActivitySession> & Pick<ActivitySession, 'activity_id' | 'user_id' | 'started_at'>,
        Partial<ActivitySession>,
        [{
          foreignKeyName: 'activity_sessions_activity_id_fkey'
          columns: ['activity_id']
          isOneToOne: false
          referencedRelation: 'activities'
          referencedColumns: ['id']
        }]
      >
    }
    Views: Record<string, never>
    Functions: {
      get_server_time: {
        Args: Record<string, never>
        Returns: string
      }
      start_activity: {
        Args: {
          p_title: string
          p_category: ActivityCategory
          p_target_area: string
          p_quantity?: number | null
          p_unit?: string
          p_preset_id?: string | null
          p_activity_date?: string
        }
        Returns: string
      }
      resume_activity: {
        Args: { p_activity_id: string }
        Returns: undefined
      }
      pause_activity: {
        Args: { p_activity_id: string }
        Returns: undefined
      }
      complete_activity: {
        Args: { p_activity_id: string; p_quantity?: number | null; p_unit?: string | null }
        Returns: undefined
      }
      add_manual_activity: {
        Args: {
          p_title: string
          p_category: ActivityCategory
          p_target_area: string
          p_started_at: string
          p_ended_at: string
          p_quantity?: number | null
          p_unit?: string
          p_notes?: string
          p_blocker_note?: string
          p_activity_date?: string | null
        }
        Returns: string
      }
      update_activity_session_time: {
        Args: { p_session_id: string; p_started_at: string; p_ended_at: string; p_activity_date?: string | null }
        Returns: undefined
      }
      update_activity_notes: {
        Args: { p_activity_id: string; p_notes: string; p_blocker_note: string }
        Returns: undefined
      }
      delete_activity: {
        Args: { p_activity_id: string }
        Returns: undefined
      }
      reorder_activity_preset: {
        Args: { p_preset_id: string; p_direction: 'up' | 'down' }
        Returns: undefined
      }
      save_work_schedule: {
        Args: {
          p_effective_from: string
          p_scheduled_break_minutes: number
          p_weekday_minutes: number[]
        }
        Returns: undefined
      }
      delete_work_schedule_period: {
        Args: { p_period_id: string }
        Returns: undefined
      }
    }
    Enums: {
      activity_status: ActivityStatus
      activity_category: ActivityCategory
    }
    CompositeTypes: Record<string, never>
  }
}
