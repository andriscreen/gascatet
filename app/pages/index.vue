<script setup lang="ts">
import { Bell, CalendarDays, Clock3, Sparkles } from '@lucide/vue'
import ActivityCard from '~/components/activity/ActivityCard.vue'
import HeroTimerCard from '~/components/timer/HeroTimerCard.vue'
import QuickPresetGrid from '~/components/timer/QuickPresetGrid.vue'
import { useActivityReminder } from '~/composables/useActivityReminder'
import { useAppNotification } from '~/composables/useAppNotification'
import type { ActivityCategory, ActivityPreset } from '~/types/database'
import { activityCategories, formatDate, formatShortDuration } from '~/utils/activity'

const user = useSupabaseUser()
const {
  activeActivity,
  busy,
  completedActivities,
  getElapsedSeconds,
  getActiveSession,
  loading,
  onHoldActivities,
  presets,
  profile,
  resumeActivity,
  startActivity,
  pauseActivity,
  completeActivity,
  serverNow,
  today,
  todaysActivities,
  totalSecondsToday
} = useActivityTimer()

const dialogOpen = ref(false)
const reminderDialogOpen = ref(false)
const pendingAction = ref(false)
const formError = ref('')
const notificationPermissionBusy = ref(false)
const { showNotification } = useAppNotification()
const {
  permission: notificationPermission,
  playReminderSound,
  promptPermissionOnce,
  refreshPermission,
  requestPermission
} = useActivityReminder()

const notificationStatusText = computed(() => {
  if (notificationPermission.value === 'granted') {
    return 'Aktif. Bunyi bell dan notifikasi browser muncul saat aktivitas berjalan lebih dari 2 jam.'
  }
  if (notificationPermission.value === 'denied') {
    return 'Diblokir browser. Izinkan notifikasi untuk situs ini lewat pengaturan browser. Pengingat di dalam aplikasi tetap berjalan selama halaman terbuka.'
  }
  if (notificationPermission.value === 'unsupported') {
    return 'Browser ini belum mendukung notifikasi sistem. Pengingat suara dan dialog di aplikasi tetap berjalan selama halaman terbuka.'
  }
  return 'Belum aktif. Izinkan notifikasi agar pengingat tetap muncul saat halaman berada di latar belakang.'
})

onMounted(() => {
  refreshPermission()
})

async function enableBrowserNotifications() {
  if (notificationPermissionBusy.value) return
  notificationPermissionBusy.value = true
  const result = await requestPermission()
  notificationPermissionBusy.value = false

  if (result === 'granted') {
    showNotification('Notifikasi browser aktif. Kamu akan diingatkan saat aktivitas berjalan lebih dari 2 jam.', 'success')
  } else if (result === 'denied') {
    showNotification('Izin notifikasi diblokir browser. Buka pengaturan situs untuk mengizinkannya.', 'info')
  } else if (result === 'unsupported') {
    showNotification('Browser ini belum mendukung notifikasi sistem. Pengingat suara di aplikasi tetap bisa dipakai.', 'info')
  }
}

function testReminderSound() {
  playReminderSound()
}

watch(formError, (message) => {
  if (message) showNotification(message, 'error')
}, { flush: 'sync' })
const form = reactive({
  title: '',
  category: 'Lainnya' as ActivityCategory,
  target_area: 'Gudang',
  quantity: '',
  unit: 'sesi'
})

const fullName = computed(() =>
  profile.value?.full_name || user.value?.user_metadata?.full_name || user.value?.email?.split('@')[0] || 'teman'
)
const greeting = computed(() => {
  const hour = new Date().getHours()
  if (hour < 11) return 'Selamat pagi'
  if (hour < 15) return 'Selamat siang'
  if (hour < 18) return 'Selamat sore'
  return 'Selamat malam'
})
const hasLongRunningActivity = computed(() => {
  const activeSession = activeActivity.value ? getActiveSession(activeActivity.value) : null
  return activeSession
    ? serverNow.value - new Date(activeSession.started_at).getTime() >= 2 * 60 * 60 * 1000
    : false
})
const activeSessionDuration = computed(() => {
  const activeSession = activeActivity.value ? getActiveSession(activeActivity.value) : null
  return activeSession
    ? Math.max(0, Math.floor((serverNow.value - new Date(activeSession.started_at).getTime()) / 1000))
    : 0
})

function openNewActivity() {
  formError.value = ''
  form.title = ''
  form.category = 'Lainnya'
  form.target_area = 'Gudang'
  form.quantity = ''
  form.unit = 'sesi'
  dialogOpen.value = true
}

async function startFromPreset(preset: ActivityPreset) {
  promptPermissionOnce()
  await startActivity({
    title: preset.title,
    category: preset.category,
    target_area: preset.default_area,
    unit: preset.default_unit,
    preset_id: preset.id
  })
}

async function startCustomActivity() {
  formError.value = ''
  if (form.title.trim().length < 2) {
    formError.value = 'Nama aktivitas minimal 2 karakter.'
    return
  }

  const quantity = form.quantity ? Number(form.quantity) : null
  if (quantity !== null && (!Number.isInteger(quantity) || quantity < 0)) {
    formError.value = 'Jumlah harus berupa bilangan bulat nol atau lebih.'
    return
  }

  promptPermissionOnce()
  pendingAction.value = true
  const success = await startActivity({
    title: form.title.trim(),
    category: form.category,
    target_area: form.target_area.trim() || 'Gudang',
    quantity,
    unit: form.unit.trim() || 'sesi'
  })
  pendingAction.value = false

  if (success) dialogOpen.value = false
}

async function pauseCurrent() {
  if (activeActivity.value) await pauseActivity(activeActivity.value.id)
}

async function pauseLongRunningActivity() {
  if (!activeActivity.value || busy.value) return

  const paused = await pauseActivity(activeActivity.value.id)
  if (paused) reminderDialogOpen.value = false
}

async function completeCurrent() {
  if (activeActivity.value) await completeActivity(activeActivity.value.id)
}

</script>

<template>
  <div class="space-y-6">
    <header class="flex items-start justify-between gap-4">
      <div class="min-w-0 flex-1">
        <p class="text-sm font-medium text-[#4D79A8]">{{ greeting }},</p>
        <h1 class="mt-1 break-words text-2xl font-bold tracking-tight text-[#223A5E] sm:text-3xl">{{ fullName }}</h1>
        <p class="mt-2 flex items-center gap-2 text-sm text-[#4D79A8]">
          <CalendarDays class="size-4" />
          {{ formatDate(new Date(`${today}T12:00:00`)) }}
        </p>
      </div>
      <Button
        variant="outline"
        size="icon"
        class="relative size-11 shrink-0 rounded-full border-[#D0E1F2] bg-white text-[#355982]"
        :aria-label="hasLongRunningActivity ? 'Aktivitas sudah berjalan lebih dari dua jam' : 'Notifikasi'"
        aria-haspopup="dialog"
        :aria-expanded="reminderDialogOpen"
        @click="reminderDialogOpen = true"
      >
        <Bell class="size-[18px]" />
        <span v-if="hasLongRunningActivity" class="absolute right-2 top-2 size-2 rounded-full bg-[#B94A48]" />
      </Button>
    </header>

    <div
      v-if="notificationPermission === 'default'"
      class="flex flex-col gap-3 rounded-2xl border border-[#D0E1F2] bg-[#F3F8FD] p-4 text-sm text-[#355982] sm:flex-row sm:items-center sm:justify-between"
    >
      <div class="flex items-start gap-2.5">
        <Bell class="mt-0.5 size-4 shrink-0 text-[#6E9ECC]" />
        <p class="leading-relaxed">
          Aktifkan notifikasi browser supaya ada bunyi pengingat saat aktivitas berjalan lebih dari 2 jam.
        </p>
      </div>
      <Button
        size="sm"
        class="shrink-0 rounded-full bg-[#223A5E] hover:bg-[#355982]"
        :disabled="notificationPermissionBusy"
        @click="enableBrowserNotifications"
      >
        {{ notificationPermissionBusy ? 'Meminta izin…' : 'Aktifkan notifikasi' }}
      </Button>
    </div>

    <Dialog v-model:open="reminderDialogOpen">
      <DialogContent class="rounded-3xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle class="text-[#223A5E]">
            {{ hasLongRunningActivity ? 'Pengingat aktivitas' : 'Tidak ada pengingat' }}
          </DialogTitle>
          <DialogDescription v-if="hasLongRunningActivity && activeActivity">
            Aktivitas <span class="font-semibold text-[#223A5E]">{{ activeActivity.title }}</span>
            sudah berjalan {{ formatShortDuration(activeSessionDuration) }} tanpa jeda.
          </DialogDescription>
          <DialogDescription v-else>
            Belum ada aktivitas yang perlu diingatkan.
          </DialogDescription>
        </DialogHeader>
        <div class="rounded-2xl bg-[#F3F8FD] p-3 text-xs leading-relaxed text-[#4D79A8]">
          <p class="font-semibold text-[#223A5E]">Pengingat aktivitas panjang</p>
          <p class="mt-1">{{ notificationStatusText }}</p>
          <div class="mt-3 flex flex-wrap gap-2">
            <Button
              v-if="notificationPermission === 'default'"
              type="button"
              size="sm"
              class="rounded-full bg-[#223A5E] hover:bg-[#355982]"
              :disabled="notificationPermissionBusy"
              @click="enableBrowserNotifications"
            >
              {{ notificationPermissionBusy ? 'Meminta izin…' : 'Aktifkan notifikasi' }}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              class="rounded-full border-[#D0E1F2] bg-white text-[#355982]"
              @click="testReminderSound"
            >
              Tes suara
            </Button>
          </div>
        </div>
        <DialogFooter>
          <Button
            v-if="hasLongRunningActivity"
            type="button"
            variant="outline"
            class="rounded-full"
            :disabled="busy"
            @click="pauseLongRunningActivity"
          >
            {{ busy ? 'Menjeda…' : 'Jeda aktivitas' }}
          </Button>
          <Button
            type="button"
            class="rounded-full bg-[#223A5E] hover:bg-[#355982]"
            @click="reminderDialogOpen = false"
          >
            Tutup
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <div class="grid grid-cols-1 gap-5 md:grid-cols-2 md:items-start lg:grid-cols-12 lg:gap-6">
      <section class="min-w-0 space-y-5 md:col-span-1 lg:col-span-5">
        <HeroTimerCard
          :activity="activeActivity"
          :elapsed-seconds="activeActivity ? getElapsedSeconds(activeActivity) : totalSecondsToday"
          :busy="busy"
          @start="openNewActivity"
          @switch="openNewActivity"
          @pause="pauseCurrent"
          @complete="completeCurrent"
        />

        <Card class="rounded-3xl border-[#D0E1F2] bg-white shadow-sm">
          <CardHeader class="pb-3">
            <div class="flex items-center justify-between">
              <div>
                <CardTitle class="text-base text-[#223A5E]">Ringkasan hari ini</CardTitle>
                <CardDescription class="mt-1">Progres aktivitasmu</CardDescription>
              </div>
              <Clock3 class="size-5 text-[#6E9ECC]" />
            </div>
          </CardHeader>
          <CardContent class="grid grid-cols-3 gap-2 px-4 pb-4 sm:gap-3 sm:px-6 sm:pb-6">
            <div class="rounded-2xl bg-[#F3F8FD] p-3 sm:p-4">
              <p class="text-[11px] leading-4 text-[#4D79A8] sm:text-xs">Durasi aktif</p>
              <p class="mt-2 text-base font-bold tabular-nums text-[#223A5E] sm:text-xl">{{ formatShortDuration(totalSecondsToday) }}</p>
            </div>
            <div class="rounded-2xl bg-[#F3F8FD] p-3 sm:p-4">
              <p class="text-[11px] leading-4 text-[#4D79A8] sm:text-xs">Selesai</p>
              <p class="mt-2 text-base font-bold text-[#223A5E] sm:text-xl">{{ completedActivities.length }} <span class="text-xs font-medium">tugas</span></p>
            </div>
            <div class="rounded-2xl bg-[#F3F8FD] p-3 sm:p-4">
              <p class="text-[11px] leading-4 text-[#4D79A8] sm:text-xs">Tertunda</p>
              <p class="mt-2 text-base font-bold text-[#223A5E] sm:text-xl">{{ onHoldActivities.length }} <span class="text-xs font-medium">tugas</span></p>
            </div>
          </CardContent>
        </Card>

        <Card class="rounded-3xl border-[#D0E1F2] bg-white shadow-sm">
          <CardHeader class="pb-2">
            <div class="flex items-center justify-between gap-3">
              <div>
                <CardTitle class="text-base text-[#223A5E]">Mulai cepat</CardTitle>
                <CardDescription class="mt-1">Satu sentuhan untuk mulai mencatat</CardDescription>
              </div>
              <Sparkles class="size-5 text-[#6E9ECC]" />
            </div>
          </CardHeader>
          <CardContent class="px-4 pb-4 sm:px-5">
            <QuickPresetGrid :presets="presets" :busy="busy" @start="startFromPreset" @custom="openNewActivity" />
          </CardContent>
        </Card>
      </section>

      <section class="min-w-0 space-y-5 md:col-span-1 lg:col-span-7">
        <Card v-if="onHoldActivities.length" class="rounded-3xl border-[#D0E1F2] bg-white shadow-sm">
          <CardHeader class="pb-3">
            <div class="flex items-center justify-between">
              <div>
                <CardTitle class="text-base text-[#223A5E]">Perlu dilanjutkan</CardTitle>
                <CardDescription class="mt-1">{{ onHoldActivities.length }} aktivitas menunggu</CardDescription>
              </div>
              <Badge class="rounded-full border-0 bg-[#FFF2D7] text-[#8B5D12]">Tertunda</Badge>
            </div>
          </CardHeader>
          <CardContent class="space-y-3">
            <ActivityCard
              v-for="activity in onHoldActivities"
              :key="activity.id"
              :activity="activity"
              :elapsed-seconds="getElapsedSeconds(activity)"
              :busy="busy"
              @resume="resumeActivity(activity.id)"
              @complete="completeActivity(activity.id)"
            />
          </CardContent>
        </Card>

        <Card class="rounded-3xl border-[#D0E1F2] bg-white shadow-sm">
          <CardHeader class="flex-row items-center justify-between space-y-0 pb-4">
            <div>
              <CardTitle class="text-base text-[#223A5E]">Aktivitas hari ini</CardTitle>
              <CardDescription class="mt-1">{{ todaysActivities.length }} aktivitas tercatat</CardDescription>
            </div>
            <NuxtLink to="/history" class="text-xs font-semibold text-[#355982] hover:underline">Lihat riwayat</NuxtLink>
          </CardHeader>
          <CardContent class="space-y-3">
            <div v-if="loading && !todaysActivities.length" class="py-8 text-center text-sm text-[#6E9ECC]">
              Memuat aktivitas…
            </div>
            <div v-else-if="!todaysActivities.length" class="rounded-2xl bg-[#F3F8FD] px-4 py-8 text-center">
              <Clock3 class="mx-auto size-7 text-[#6E9ECC]" />
              <p class="mt-3 text-sm font-semibold text-[#223A5E]">Belum ada aktivitas hari ini</p>
              <p class="mt-1 text-xs text-[#4D79A8]">Pilih preset atau mulai aktivitas baru.</p>
            </div>
            <ActivityCard
              v-for="activity in todaysActivities"
              :key="activity.id"
              :activity="activity"
              :elapsed-seconds="getElapsedSeconds(activity)"
              :busy="busy"
              @resume="resumeActivity(activity.id)"
              @complete="completeActivity(activity.id)"
            />
          </CardContent>
        </Card>
      </section>
    </div>

    <Dialog v-model:open="dialogOpen">
      <DialogContent class="max-h-[90dvh] overflow-y-auto rounded-3xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle class="text-[#223A5E]">Aktivitas baru</DialogTitle>
          <DialogDescription>
            Sesi mulai dicatat saat kamu menekan Mulai sekarang; aktivitas yang sedang berjalan otomatis ditunda.
          </DialogDescription>
        </DialogHeader>
        <form class="space-y-4" @submit.prevent="startCustomActivity">
          <div class="space-y-2">
            <Label for="activity-title">Nama aktivitas</Label>
            <Input id="activity-title" v-model="form.title" placeholder="Contoh: Packing APD shift pagi" required />
          </div>
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="space-y-2">
              <Label for="activity-category">Kategori</Label>
              <select id="activity-category" v-model="form.category" class="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-[#223A5E]">
                <option v-for="category in activityCategories" :key="category" :value="category">{{ category }}</option>
              </select>
            </div>
            <div class="space-y-2">
              <Label for="activity-area">Area kerja</Label>
              <Input id="activity-area" v-model="form.target_area" placeholder="Gudang / Line Produksi" />
            </div>
          </div>
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="space-y-2">
              <Label for="activity-quantity">Jumlah (opsional)</Label>
              <Input id="activity-quantity" v-model="form.quantity" type="number" min="0" placeholder="0" />
            </div>
            <div class="space-y-2">
              <Label for="activity-unit">Satuan</Label>
              <Input id="activity-unit" v-model="form.unit" placeholder="sesi" />
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" class="rounded-full" @click="dialogOpen = false">Batal</Button>
            <Button type="submit" class="rounded-full bg-[#223A5E] hover:bg-[#355982]" :disabled="busy || pendingAction">
              {{ pendingAction ? 'Memulai…' : 'Mulai sekarang' }}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </div>
</template>
