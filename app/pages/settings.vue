<script setup lang="ts">
import { ArrowDown, ArrowUp, CalendarDays, LogOut, Pencil, Plus, Save, Trash2, UserRound, X } from '@lucide/vue'
import type {
  ActivityCategory,
  ActivityPreset,
  WorkScheduleExceptionKind,
  WorkSchedulePeriod
} from '~/types/database'
import { activityCategories, formatDate, formatShortDuration } from '~/utils/activity'

const user = useSupabaseUser()
const supabase = useSupabaseClient()
const {
  busy,
  createPreset,
  deletePreset,
  deleteWorkScheduleException,
  deleteWorkSchedulePeriod,
  errorMessage,
  movePreset,
  presets,
  profile,
  saveProfile,
  saveWorkSchedule,
  saveWorkScheduleException,
  today,
  updatePreset,
  workScheduleExceptions,
  workSchedulePeriods
} = useActivityTimer()

// Index mengikuti Date.getDay(): 0 = Minggu, 1 = Senin, ..., 6 = Sabtu (dalam jam).
const profileForm = reactive({
  full_name: '',
  role_title: 'Production Support',
  work_area: 'Area Produksi',
  scheduled_break_minutes: 60,
  weekday_hours: [0, 8, 8, 8, 8, 8, 0] as number[],
  schedule_effective_from: today.value
})
const scheduleBaseline = ref<{
  scheduled_break_minutes: number
  weekday_minutes: number[]
} | null>(null)
const scheduleInitialized = ref(false)
const exceptionForm = reactive({
  exception_date: today.value,
  kind: 'leave' as WorkScheduleExceptionKind,
  work_hours: 5,
  break_minutes: 30,
  note: ''
})
const weekdays = [
  { value: 1, label: 'Sen' },
  { value: 2, label: 'Sel' },
  { value: 3, label: 'Rab' },
  { value: 4, label: 'Kam' },
  { value: 5, label: 'Jum' },
  { value: 6, label: 'Sab' },
  { value: 0, label: 'Min' }
]
const presetForm = reactive({
  title: '',
  category: 'Lainnya' as ActivityCategory,
  default_area: 'Gudang',
  default_unit: 'sesi',
  icon: 'Package'
})
const successMessage = ref('')
const pendingPreset = ref(false)
const editingPresetId = ref<string | null>(null)
const passwordForm = reactive({
  newPassword: '',
  confirmPassword: ''
})
const pendingPasswordChange = ref(false)
const { showNotification } = useAppNotification()

watch(errorMessage, (message) => {
  if (message) showNotification(message, 'error')
}, { flush: 'sync' })

watch(successMessage, (message) => {
  if (message) showNotification(message, 'success')
}, { flush: 'sync' })

const exceptionWorkHours = computed({
  get: () => exceptionForm.work_hours,
  set: (hours: number) => {
    exceptionForm.work_hours = Number.isFinite(hours) ? hours : 0
  }
})
function weekdayMinutesFromForm() {
  return profileForm.weekday_hours.map((hours) => {
    const value = Number(hours)
    return Number.isFinite(value) ? Math.round(value * 60) : 0
  })
}

function weekdayMinutesFromProfileFallback(value: {
  scheduled_work_minutes: number
  work_days: number[]
}) {
  return Array.from({ length: 7 }, (_, day) =>
    value.work_days.includes(day) ? value.scheduled_work_minutes : 0
  )
}

function normalizeWeekdayMinutes(minutes: number[]) {
  return Array.from({ length: 7 }, (_, day) => Math.max(0, Math.round(minutes[day] ?? 0)))
}

const normalizedWeekdayMinutes = computed(() => weekdayMinutesFromForm().join(','))
const scheduleChanged = computed(() => {
  const baseline = scheduleBaseline.value
  if (!baseline) return false
  return profileForm.scheduled_break_minutes !== baseline.scheduled_break_minutes
    || normalizedWeekdayMinutes.value !== baseline.weekday_minutes.join(',')
})

function findScheduleAt(dateKey: string) {
  const sorted = [...workSchedulePeriods.value].sort((a, b) =>
    a.effective_from.localeCompare(b.effective_from)
  )
  let active: WorkSchedulePeriod | null = null
  for (const period of sorted) {
    if (period.effective_from <= dateKey) active = period
    else break
  }
  if (active) {
    return {
      scheduled_break_minutes: active.scheduled_break_minutes,
      weekday_work_minutes: Array.isArray(active.weekday_work_minutes) && active.weekday_work_minutes.length === 7
        ? active.weekday_work_minutes
        : weekdayMinutesFromProfileFallback(active)
    }
  }
  if (!profile.value) return null
  return {
    scheduled_break_minutes: profile.value.scheduled_break_minutes,
    weekday_work_minutes: weekdayMinutesFromProfileFallback(profile.value)
  }
}

function setScheduleBaseline(schedule: {
  scheduled_break_minutes: number
  weekday_work_minutes: number[]
}) {
  scheduleBaseline.value = {
    scheduled_break_minutes: schedule.scheduled_break_minutes,
    weekday_minutes: normalizeWeekdayMinutes(schedule.weekday_work_minutes)
  }
}

function getWeekdayHours(day: number) {
  return profileForm.weekday_hours[day] ?? 0
}

function setWeekdayHours(day: number, value: number | string) {
  const numeric = Number(value)
  profileForm.weekday_hours[day] = Number.isFinite(numeric) ? numeric : 0
}

function toggleWeekday(day: number) {
  profileForm.weekday_hours[day] = getWeekdayHours(day) > 0 ? 0 : 8
}

function formatWeekdaySchedule(minutes: number[]) {
  const grouped = new Map<number, number[]>()
  for (const weekday of weekdays) {
    const dayMinutes = Math.max(0, Math.round(minutes[weekday.value] ?? 0))
    if (!dayMinutes) continue
    const days = grouped.get(dayMinutes) ?? []
    days.push(weekday.value)
    grouped.set(dayMinutes, days)
  }
  const labelByDay = new Map(weekdays.map((weekday) => [weekday.value, weekday.label]))
  return [...grouped.entries()]
    .map(([dayMinutes, days]) =>
      `${days.map((day) => labelByDay.get(day)).filter(Boolean).join(', ')} ${formatShortDuration(dayMinutes * 60)}`
    )
    .join(' · ')
}

function canDeleteSchedulePeriod(period: WorkSchedulePeriod) {
  return workSchedulePeriods.value.some((other) => other.effective_from < period.effective_from)
}

function isInitialSchedulePeriod(period: WorkSchedulePeriod) {
  return period.effective_from === '1970-01-01'
}

function exceptionKindLabel(kind: WorkScheduleExceptionKind) {
  if (kind === 'leave') return 'Cuti'
  if (kind === 'holiday') return 'Libur'
  return 'Jam khusus'
}

watch(profile, (value) => {
  if (!value) return
  profileForm.full_name = value.full_name
  profileForm.role_title = value.role_title
  profileForm.work_area = value.work_area
}, { immediate: true })

watch([profile, workSchedulePeriods], ([value]) => {
  if (!value || scheduleInitialized.value) return
  const schedule = findScheduleAt(today.value) ?? {
    scheduled_break_minutes: value.scheduled_break_minutes,
    weekday_work_minutes: weekdayMinutesFromProfileFallback(value)
  }
  profileForm.scheduled_break_minutes = schedule.scheduled_break_minutes
  profileForm.weekday_hours = normalizeWeekdayMinutes(schedule.weekday_work_minutes)
    .map((minutes) => minutes / 60)
  profileForm.schedule_effective_from = today.value
  setScheduleBaseline(schedule)
  scheduleInitialized.value = true
}, { immediate: true })

async function submitProfile() {
  successMessage.value = ''
  const weekdayMinutes = weekdayMinutesFromForm()
  if (!weekdayMinutes.some((minutes) => minutes > 0)) {
    errorMessage.value = 'Pilih minimal satu hari kerja.'
    return
  }

  if (
    weekdayMinutes.some((minutes) => minutes < 0 || minutes > 960 || (minutes > 0 && minutes < 60))
    || !Number.isInteger(profileForm.scheduled_break_minutes)
    || profileForm.scheduled_break_minutes < 0
    || profileForm.scheduled_break_minutes > 240
  ) {
    errorMessage.value = 'Periksa kembali jam kerja per hari dan istirahat yang diisi.'
    return
  }

  if (scheduleChanged.value && !profileForm.schedule_effective_from) {
    errorMessage.value = 'Tanggal berlaku jadwal kerja wajib diisi.'
    return
  }

  const scheduleWasChanged = scheduleChanged.value
  const identitySaved = await saveProfile({
    full_name: profileForm.full_name,
    role_title: profileForm.role_title,
    work_area: profileForm.work_area
  })
  if (!identitySaved) return

  if (scheduleWasChanged) {
    const scheduleSaved = await saveWorkSchedule({
      effective_from: profileForm.schedule_effective_from,
      scheduled_break_minutes: profileForm.scheduled_break_minutes,
      weekday_work_minutes: weekdayMinutes
    })
    if (!scheduleSaved) return
    setScheduleBaseline({
      scheduled_break_minutes: profileForm.scheduled_break_minutes,
      weekday_work_minutes: weekdayMinutes
    })
  }

  successMessage.value = scheduleWasChanged
    ? 'Profil dan jadwal kerja berhasil diperbarui.'
    : 'Profil berhasil diperbarui.'
}

async function removeSchedulePeriod(period: WorkSchedulePeriod) {
  successMessage.value = ''
  if (await deleteWorkSchedulePeriod(period.id)) {
    successMessage.value = 'Periode jadwal kerja berhasil dihapus.'
  }
}

async function submitException() {
  successMessage.value = ''
  if (!exceptionForm.exception_date) {
    errorMessage.value = 'Tanggal pengecualian wajib diisi.'
    return
  }

  let workMinutes = 0
  let breakMinutes = 0
  if (exceptionForm.kind === 'custom') {
    workMinutes = Math.round(exceptionForm.work_hours * 60)
    breakMinutes = exceptionForm.break_minutes
    if (
      !Number.isFinite(workMinutes)
      || workMinutes < 60
      || workMinutes > 960
      || !Number.isInteger(breakMinutes)
      || breakMinutes < 0
      || breakMinutes > 240
    ) {
      errorMessage.value = 'Periksa kembali jam kerja khusus dan istirahatnya.'
      return
    }
  }

  const saved = await saveWorkScheduleException({
    exception_date: exceptionForm.exception_date,
    kind: exceptionForm.kind,
    scheduled_work_minutes: workMinutes,
    scheduled_break_minutes: breakMinutes,
    note: exceptionForm.note.trim()
  })
  if (saved) {
    exceptionForm.note = ''
    successMessage.value = 'Pengecualian hari berhasil disimpan.'
  }
}

async function removeException(exceptionId: string) {
  successMessage.value = ''
  if (await deleteWorkScheduleException(exceptionId)) {
    successMessage.value = 'Pengecualian hari berhasil dihapus.'
  }
}

async function changePassword() {
  errorMessage.value = ''
  successMessage.value = ''

  if (passwordForm.newPassword.length < 8) {
    errorMessage.value = 'Kata sandi baru minimal 8 karakter.'
    return
  }

  if (passwordForm.newPassword !== passwordForm.confirmPassword) {
    errorMessage.value = 'Konfirmasi kata sandi tidak cocok.'
    return
  }

  pendingPasswordChange.value = true
  try {
    const { error } = await supabase.auth.updateUser({ password: passwordForm.newPassword })
    if (error) {
      console.error('[settings] Supabase password update failed', {
        code: error.code,
        status: error.status
      })
      errorMessage.value = error.code === 'weak_password'
        ? 'Kata sandi belum memenuhi persyaratan keamanan Supabase.'
        : 'Gagal mengubah kata sandi. Periksa koneksi lalu coba lagi.'
      return
    }

    passwordForm.newPassword = ''
    passwordForm.confirmPassword = ''
    successMessage.value = 'Kata sandi berhasil diubah.'
  } catch (error) {
    console.error('[settings] Unexpected password update error', error)
    errorMessage.value = 'Koneksi terputus. Periksa jaringan lalu coba lagi.'
  } finally {
    pendingPasswordChange.value = false
  }
}

async function submitPreset() {
  successMessage.value = ''
  if (presetForm.title.trim().length < 2) return

  pendingPreset.value = true
  const input = {
    title: presetForm.title.trim(),
    category: presetForm.category,
    default_area: presetForm.default_area.trim() || 'Gudang',
    default_unit: presetForm.default_unit.trim() || 'sesi',
    icon: presetForm.icon
  }
  const saved = editingPresetId.value
    ? await updatePreset(editingPresetId.value, input)
    : await createPreset(input)
  pendingPreset.value = false

  if (saved) {
    successMessage.value = editingPresetId.value ? 'Preset berhasil diperbarui.' : 'Preset berhasil ditambahkan.'
    clearPresetForm()
  }
}

function editPreset(preset: ActivityPreset) {
  editingPresetId.value = preset.id
  presetForm.title = preset.title
  presetForm.category = preset.category
  presetForm.default_area = preset.default_area
  presetForm.default_unit = preset.default_unit
  presetForm.icon = preset.icon
  successMessage.value = ''
}

function clearPresetForm() {
  editingPresetId.value = null
  presetForm.title = ''
  presetForm.category = 'Lainnya'
  presetForm.default_area = 'Gudang'
  presetForm.default_unit = 'sesi'
  presetForm.icon = 'Package'
}

async function removePreset(id: string) {
  successMessage.value = ''
  if (await deletePreset(id)) {
    if (editingPresetId.value === id) clearPresetForm()
    successMessage.value = 'Preset berhasil dihapus.'
  }
}

async function reorderPreset(id: string, direction: 'up' | 'down') {
  successMessage.value = ''
  if (await movePreset(id, direction)) successMessage.value = 'Urutan preset diperbarui.'
}

async function signOut() {
  const { error } = await supabase.auth.signOut()
  if (error) {
    errorMessage.value = 'Gagal keluar. Periksa koneksi lalu coba lagi.'
    return
  }
  await navigateTo('/login')
}

</script>

<template>
  <div class="space-y-6">
    <header>
      <p class="text-sm font-medium text-[#4D79A8]">Akun & preferensi</p>
      <h1 class="mt-1 text-2xl font-bold tracking-tight text-[#223A5E] sm:text-3xl">Preset & profil</h1>
      <p class="mt-2 text-sm text-[#4D79A8]">Atur identitas kerja dan tombol mulai cepatmu.</p>
    </header>

    <div class="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Card class="min-w-0 rounded-3xl border-[#D0E1F2] bg-white shadow-sm">
        <CardHeader>
          <div class="flex items-center gap-3">
            <span class="grid size-10 place-items-center rounded-2xl bg-[#E6F0FA] text-[#355982]">
              <UserRound class="size-5" />
            </span>
            <div class="min-w-0">
              <CardTitle class="text-base text-[#223A5E]">Profil kerja</CardTitle>
              <CardDescription class="mt-1 break-all">{{ user?.email }}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <form class="space-y-4" @submit.prevent="submitProfile">
            <div class="space-y-2">
              <Label for="full-name">Nama lengkap</Label>
              <Input id="full-name" v-model="profileForm.full_name" required minlength="2" />
            </div>
            <div class="space-y-2">
              <Label for="role-title">Jabatan</Label>
              <Input id="role-title" v-model="profileForm.role_title" placeholder="Production Support" />
            </div>
            <div class="space-y-2">
              <Label for="work-area">Area kerja utama</Label>
              <Input id="work-area" v-model="profileForm.work_area" placeholder="Jatake / Area Produksi" />
            </div>
            <div class="space-y-4 rounded-2xl bg-[#F3F8FD] p-4">
              <div>
                <h3 class="text-sm font-semibold text-[#223A5E]">Jadwal kerja</h3>
                <p class="mt-1 text-xs leading-relaxed text-[#4D79A8]">
                  Jadwal adalah acuan laporan dan berlaku mulai tanggal efektif. Mengubah jadwal tidak mengubah periode sebelumnya. Istirahat terjadwal tidak dihitung sebagai jam kerja efektif.
                </p>
              </div>
              <div class="space-y-2">
                <Label for="scheduled-break-minutes">Istirahat terjadwal (menit)</Label>
                <Input
                  id="scheduled-break-minutes"
                  v-model.number="profileForm.scheduled_break_minutes"
                  type="number"
                  min="0"
                  max="240"
                  step="5"
                  required
                />
              </div>
              <fieldset class="space-y-2">
                <legend class="text-sm font-medium text-[#223A5E]">Jam kerja per hari</legend>
                <p class="text-xs leading-relaxed text-[#4D79A8]">
                  Aktifkan hari kerja lalu isi jam efektifnya. Jam tiap hari boleh berbeda, misalnya Sabtu lebih pendek.
                </p>
                <div class="grid gap-2 sm:grid-cols-2">
                  <div
                    v-for="weekday in weekdays"
                    :key="weekday.value"
                    class="flex items-center justify-between gap-2 rounded-full border px-3 py-1.5 text-xs transition-colors"
                    :class="getWeekdayHours(weekday.value) > 0
                      ? 'border-[#223A5E] bg-white text-[#223A5E]'
                      : 'border-[#D0E1F2] bg-white/60 text-[#6E9ECC]'"
                  >
                    <label class="flex cursor-pointer items-center gap-2 font-medium">
                      <input
                        type="checkbox"
                        class="sr-only"
                        :checked="getWeekdayHours(weekday.value) > 0"
                        @change="toggleWeekday(weekday.value)"
                      />
                      <span
                        class="grid size-4 place-items-center rounded-full border"
                        :class="getWeekdayHours(weekday.value) > 0
                          ? 'border-[#223A5E] bg-[#223A5E]'
                          : 'border-[#9FC0E3] bg-white'"
                      >
                        <span
                          v-if="getWeekdayHours(weekday.value) > 0"
                          class="size-1.5 rounded-full bg-white"
                        />
                      </span>
                      {{ weekday.label }}
                    </label>
                    <span v-if="getWeekdayHours(weekday.value) > 0" class="flex items-center gap-1">
                      <Input
                        :model-value="getWeekdayHours(weekday.value)"
                        type="number"
                        min="1"
                        max="16"
                        step="0.25"
                        class="h-8 w-16 rounded-full bg-white px-2 text-center text-xs"
                        :aria-label="`Jam kerja ${weekday.label}`"
                        required
                        @update:model-value="setWeekdayHours(weekday.value, $event)"
                      />
                      <span class="text-[11px] text-[#4D79A8]">jam</span>
                    </span>
                    <span v-else class="text-[11px]">Libur</span>
                  </div>
                </div>
              </fieldset>
              <div class="space-y-2">
                <Label for="schedule-effective-from">Jadwal ini berlaku mulai</Label>
                <div class="relative">
                  <CalendarDays class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#6E9ECC]" />
                  <Input
                    id="schedule-effective-from"
                    v-model="profileForm.schedule_effective_from"
                    type="date"
                    class="bg-white pl-10"
                    required
                  />
                </div>
                <p class="text-xs leading-relaxed text-[#4D79A8]">
                  Laporan sebelum tanggal ini tetap memakai jadwal yang berlaku sebelumnya.
                  <span v-if="scheduleChanged" class="font-medium text-[#355982]">Perubahan jadwal akan disimpan sebagai periode baru.</span>
                </p>
              </div>

              <div v-if="workSchedulePeriods.length" class="space-y-2 border-t border-[#D0E1F2] pt-3">
                <p class="text-xs font-semibold text-[#223A5E]">Riwayat periode jadwal</p>
                <ul class="max-h-48 space-y-2 overflow-y-auto pr-1">
                  <li
                    v-for="period in workSchedulePeriods"
                    :key="period.id"
                    class="flex items-start justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs text-[#4D79A8]"
                  >
                    <span class="min-w-0">
                      <span class="block font-medium text-[#223A5E]">
                        <template v-if="isInitialSchedulePeriod(period)">Jadwal awal</template>
                        <template v-else>
                          Mulai {{ formatDate(new Date(`${period.effective_from}T12:00:00`), { day: 'numeric', month: 'short', year: 'numeric' }) }}
                        </template>
                      </span>
                      <span
                        v-if="isInitialSchedulePeriod(period)"
                        class="mt-0.5 block text-[#6E9ECC]"
                      >
                        Dipakai untuk periode sebelum perubahan jadwal pertama
                      </span>
                      <span class="mt-0.5 block">
                        {{ formatWeekdaySchedule(period.weekday_work_minutes) || 'Tanpa hari kerja' }}
                      </span>
                    </span>
                    <Button
                      v-if="canDeleteSchedulePeriod(period)"
                      type="button"
                      variant="ghost"
                      size="icon"
                      class="size-7 shrink-0 rounded-full text-[#6E9ECC] hover:bg-red-50 hover:text-red-700"
                      :disabled="busy"
                      :aria-label="`Hapus periode jadwal mulai ${period.effective_from}`"
                      @click="removeSchedulePeriod(period)"
                    >
                      <Trash2 class="size-3.5" />
                    </Button>
                  </li>
                </ul>
              </div>
            </div>
            <Button class="w-full rounded-full bg-[#223A5E] hover:bg-[#355982]" :disabled="busy">
              <Save class="size-4" />
              Simpan profil
            </Button>
          </form>

          <form class="mt-6 space-y-4 border-t border-[#E6F0FA] pt-5" @submit.prevent="changePassword">
            <div>
              <h3 class="text-sm font-semibold text-[#223A5E]">Ganti kata sandi</h3>
              <p class="mt-1 text-xs leading-relaxed text-[#4D79A8]">
                Gunakan kata sandi baru minimal 8 karakter.
              </p>
            </div>
            <div class="space-y-2">
              <Label for="new-password">Kata sandi baru</Label>
              <Input
                id="new-password"
                v-model="passwordForm.newPassword"
                type="password"
                autocomplete="new-password"
                minlength="8"
                required
              />
            </div>
            <div class="space-y-2">
              <Label for="confirm-password">Konfirmasi kata sandi baru</Label>
              <Input
                id="confirm-password"
                v-model="passwordForm.confirmPassword"
                type="password"
                autocomplete="new-password"
                minlength="8"
                required
              />
            </div>
            <Button
              type="submit"
              variant="outline"
              class="w-full rounded-full border-[#D0E1F2] text-[#355982]"
              :disabled="pendingPasswordChange"
            >
              {{ pendingPasswordChange ? 'Mengubah kata sandi…' : 'Simpan kata sandi baru' }}
            </Button>
          </form>

          <div class="mt-4 border-t border-[#E6F0FA] pt-4">
            <Button variant="outline" class="w-full rounded-full border-[#D0E1F2] text-[#355982]" @click="signOut">
              <LogOut class="size-4" />
              Keluar dari akun
            </Button>
          </div>
        </CardContent>
      </Card>

      <div class="min-w-0 space-y-5">
        <Card class="rounded-3xl border-[#D0E1F2] bg-white shadow-sm">
          <CardHeader>
            <CardTitle class="text-base text-[#223A5E]">Cuti, libur & jam khusus</CardTitle>
            <CardDescription class="mt-1">
              Sesuaikan target hari kerja pada tanggal tertentu tanpa mengubah jadwal rutin.
            </CardDescription>
          </CardHeader>
          <CardContent class="space-y-4">
            <form class="space-y-4" @submit.prevent="submitException">
              <div class="grid gap-3 sm:grid-cols-2">
                <div class="space-y-2">
                  <Label for="exception-date">Tanggal</Label>
                  <Input id="exception-date" v-model="exceptionForm.exception_date" type="date" required />
                </div>
                <div class="space-y-2">
                  <Label for="exception-kind">Jenis</Label>
                  <select
                    id="exception-kind"
                    v-model="exceptionForm.kind"
                    class="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-[#223A5E]"
                  >
                    <option value="leave">Cuti</option>
                    <option value="holiday">Libur</option>
                    <option value="custom">Jam khusus</option>
                  </select>
                </div>
              </div>
              <div v-if="exceptionForm.kind === 'custom'" class="grid gap-3 sm:grid-cols-2">
                <div class="space-y-2">
                  <Label for="exception-work-hours">Jam kerja efektif</Label>
                  <Input
                    id="exception-work-hours"
                    v-model.number="exceptionWorkHours"
                    type="number"
                    min="1"
                    max="16"
                    step="0.25"
                    required
                  />
                </div>
                <div class="space-y-2">
                  <Label for="exception-break-minutes">Istirahat (menit)</Label>
                  <Input
                    id="exception-break-minutes"
                    v-model.number="exceptionForm.break_minutes"
                    type="number"
                    min="0"
                    max="240"
                    step="5"
                    required
                  />
                </div>
              </div>
              <div class="space-y-2">
                <Label for="exception-note">Catatan (opsional)</Label>
                <Input id="exception-note" v-model="exceptionForm.note" placeholder="Contoh: cuti tahunan / Sabtu pendek" />
              </div>
              <Button type="submit" class="w-full rounded-full bg-[#223A5E] hover:bg-[#355982]" :disabled="busy">
                <Plus class="size-4" />
                Simpan pengecualian
              </Button>
            </form>

            <ul v-if="workScheduleExceptions.length" class="space-y-2 border-t border-[#E6F0FA] pt-4">
              <li
                v-for="exception in workScheduleExceptions"
                :key="exception.id"
                class="flex items-start justify-between gap-3 rounded-2xl bg-[#F3F8FD] px-3 py-2.5 text-xs"
              >
                <span class="min-w-0">
                  <span class="block font-semibold text-[#223A5E]">
                    {{ formatDate(new Date(`${exception.exception_date}T12:00:00`), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) }}
                    · {{ exceptionKindLabel(exception.kind) }}
                  </span>
                  <span v-if="exception.kind === 'custom'" class="mt-0.5 block text-[#4D79A8]">
                    {{ formatShortDuration(exception.scheduled_work_minutes * 60) }} kerja
                    <template v-if="exception.scheduled_break_minutes">
                      + {{ formatShortDuration(exception.scheduled_break_minutes * 60) }} istirahat
                    </template>
                  </span>
                  <span v-if="exception.note" class="mt-0.5 block break-words text-[#4D79A8]">{{ exception.note }}</span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  class="size-7 shrink-0 rounded-full text-[#6E9ECC] hover:bg-red-50 hover:text-red-700"
                  :disabled="busy"
                  :aria-label="`Hapus pengecualian ${exception.exception_date}`"
                  @click="removeException(exception.id)"
                >
                  <Trash2 class="size-3.5" />
                </Button>
              </li>
            </ul>
          </CardContent>
        </Card>

        <Card class="rounded-3xl border-[#D0E1F2] bg-white shadow-sm">
          <CardHeader>
            <CardTitle class="text-base text-[#223A5E]">
              {{ editingPresetId ? 'Edit preset aktivitas' : 'Tambah preset aktivitas' }}
            </CardTitle>
            <CardDescription class="mt-1">Preset tampil di bagian Mulai cepat.</CardDescription>
          </CardHeader>
          <CardContent>
            <form class="space-y-4" @submit.prevent="submitPreset">
              <div class="space-y-2">
                <Label for="preset-title">Nama preset</Label>
                <Input id="preset-title" v-model="presetForm.title" minlength="2" required placeholder="Contoh: Stock opname rak A" />
              </div>
              <div class="grid gap-4 sm:grid-cols-2">
                <div class="space-y-2">
                  <Label for="preset-category">Kategori</Label>
                  <select id="preset-category" v-model="presetForm.category" class="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-[#223A5E]">
                    <option v-for="category in activityCategories" :key="category" :value="category">{{ category }}</option>
                  </select>
                </div>
                <div class="space-y-2">
                  <Label for="preset-icon">Ikon</Label>
                  <select id="preset-icon" v-model="presetForm.icon" class="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-[#223A5E]">
                    <option value="Package">Paket</option>
                    <option value="ShieldCheck">APD</option>
                    <option value="Truck">Penerimaan</option>
                    <option value="Send">Distribusi</option>
                    <option value="ClipboardCheck">Pengecekan</option>
                  </select>
                </div>
                <div class="space-y-2">
                  <Label for="preset-area">Area default</Label>
                  <Input id="preset-area" v-model="presetForm.default_area" required />
                </div>
                <div class="space-y-2">
                  <Label for="preset-unit">Satuan output</Label>
                  <Input id="preset-unit" v-model="presetForm.default_unit" placeholder="sesi" />
                </div>
              </div>
              <Button class="w-full rounded-full bg-[#223A5E] hover:bg-[#355982]" :disabled="busy || pendingPreset">
                <Plus class="size-4" />
                {{ pendingPreset ? 'Menyimpan…' : editingPresetId ? 'Simpan perubahan' : 'Tambah preset' }}
              </Button>
              <Button
                v-if="editingPresetId"
                type="button"
                variant="outline"
                class="w-full rounded-full border-[#D0E1F2] text-[#355982]"
                @click="clearPresetForm"
              >
                <X class="size-4" />
                Batal mengedit
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card class="rounded-3xl border-[#D0E1F2] bg-white shadow-sm">
          <CardHeader>
            <CardTitle class="text-base text-[#223A5E]">Preset tersimpan</CardTitle>
            <CardDescription class="mt-1">{{ presets.length }} preset aktif</CardDescription>
          </CardHeader>
          <CardContent>
            <div v-if="!presets.length" class="rounded-2xl bg-[#F3F8FD] px-4 py-8 text-center text-sm text-[#4D79A8]">
              Belum ada preset. Tambahkan preset untuk mulai lebih cepat.
            </div>
            <ul v-else class="divide-y divide-[#E6F0FA]">
              <li v-for="(preset, index) in presets" :key="preset.id" class="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <span class="min-w-0">
                  <span class="block truncate text-sm font-semibold text-[#223A5E]">{{ preset.title }}</span>
                  <span class="mt-1 block truncate text-xs text-[#6E9ECC]">{{ preset.category }} · {{ preset.default_area }} · {{ preset.default_unit }}</span>
                </span>
                <div class="flex shrink-0 items-center gap-0.5">
                  <Button
                    variant="ghost"
                    size="icon"
                    class="size-8 rounded-full text-[#4D79A8]"
                    :disabled="busy || index === 0"
                    :aria-label="`Pindahkan ${preset.title} ke atas`"
                    @click="reorderPreset(preset.id, 'up')"
                  >
                    <ArrowUp class="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    class="size-8 rounded-full text-[#4D79A8]"
                    :disabled="busy || index === presets.length - 1"
                    :aria-label="`Pindahkan ${preset.title} ke bawah`"
                    @click="reorderPreset(preset.id, 'down')"
                  >
                    <ArrowDown class="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    class="size-8 rounded-full text-[#4D79A8]"
                    :disabled="busy"
                    :aria-label="`Edit preset ${preset.title}`"
                    @click="editPreset(preset)"
                  >
                    <Pencil class="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    class="size-8 rounded-full text-[#4D79A8] hover:bg-red-50 hover:text-red-700"
                    :disabled="busy"
                    :aria-label="`Hapus preset ${preset.title}`"
                    @click="removePreset(preset.id)"
                  >
                    <Trash2 class="size-4" />
                  </Button>
                </div>
              </li>
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  </div>
</template>
