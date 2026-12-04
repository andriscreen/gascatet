<script setup lang="ts">
import { ArrowDown, ArrowUp, LogOut, Pencil, Plus, Save, Trash2, UserRound, X } from '@lucide/vue'
import type { ActivityCategory, ActivityPreset } from '~/types/database'
import { activityCategories } from '~/utils/activity'

const user = useSupabaseUser()
const supabase = useSupabaseClient()
const {
  busy,
  createPreset,
  deletePreset,
  errorMessage,
  movePreset,
  presets,
  profile,
  saveProfile,
  updatePreset
} = useActivityTimer()

const profileForm = reactive({
  full_name: '',
  role_title: 'Production Support',
  work_area: 'Area Produksi',
  scheduled_work_minutes: 480,
  scheduled_break_minutes: 60,
  work_days: [1, 2, 3, 4, 5] as number[]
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
const scheduledWorkHours = computed({
  get: () => profileForm.scheduled_work_minutes / 60,
  set: (hours: number) => {
    profileForm.scheduled_work_minutes = Math.round(hours * 60)
  }
})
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

watch(profile, (value) => {
  if (!value) return
  profileForm.full_name = value.full_name
  profileForm.role_title = value.role_title
  profileForm.work_area = value.work_area
  profileForm.scheduled_work_minutes = value.scheduled_work_minutes ?? 480
  profileForm.scheduled_break_minutes = value.scheduled_break_minutes ?? 60
  profileForm.work_days = Array.isArray(value.work_days) ? [...value.work_days] : [1, 2, 3, 4, 5]
}, { immediate: true })

async function submitProfile() {
  successMessage.value = ''
  if (!profileForm.work_days.length) {
    errorMessage.value = 'Pilih minimal satu hari kerja.'
    return
  }

  if (
    !Number.isInteger(profileForm.scheduled_work_minutes)
    || !Number.isInteger(profileForm.scheduled_break_minutes)
    || profileForm.scheduled_work_minutes < 60
    || profileForm.scheduled_work_minutes > 960
    || profileForm.scheduled_break_minutes < 0
    || profileForm.scheduled_break_minutes > 240
  ) {
    errorMessage.value = 'Periksa kembali durasi kerja dan istirahat yang diisi.'
    return
  }

  const saved = await saveProfile(profileForm)
  if (saved) successMessage.value = 'Profil berhasil diperbarui.'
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
                  Jadwal standar sebagai acuan laporan, termasuk periode sebelumnya. Istirahat terjadwal tidak dihitung sebagai jam kerja efektif.
                </p>
              </div>
              <div class="grid gap-3 sm:grid-cols-2">
                <div class="space-y-2">
                  <Label for="scheduled-work-hours">Jam kerja efektif per hari</Label>
                  <Input
                    id="scheduled-work-hours"
                    v-model.number="scheduledWorkHours"
                    type="number"
                    min="1"
                    max="16"
                    step="0.25"
                    required
                  />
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
              </div>
              <fieldset class="space-y-2">
                <legend class="text-sm font-medium text-[#223A5E]">Hari kerja</legend>
                <div class="flex flex-wrap gap-2">
                  <label
                    v-for="weekday in weekdays"
                    :key="weekday.value"
                    class="flex cursor-pointer items-center gap-2 rounded-full border px-3 py-2 text-xs font-medium transition-colors"
                    :class="profileForm.work_days.includes(weekday.value)
                      ? 'border-[#223A5E] bg-[#223A5E] text-white'
                      : 'border-[#D0E1F2] bg-white text-[#355982]'"
                  >
                    <input
                      v-model="profileForm.work_days"
                      type="checkbox"
                      :value="weekday.value"
                      class="sr-only"
                    />
                    {{ weekday.label }}
                  </label>
                </div>
              </fieldset>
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
