<script setup lang="ts">
import { CalendarDays, Clock3, Plus, Search, SlidersHorizontal } from '@lucide/vue'
import ActivityCard from '~/components/activity/ActivityCard.vue'
import SessionEditDialog from '~/components/activity/SessionEditDialog.vue'
import { useAppNotification } from '~/composables/useAppNotification'
import type { ActivityCategory, ActivityStatus, ActivityWithSessions, Database } from '~/types/database'
import { activityCategories, formatDate } from '~/utils/activity'

const supabase = useSupabaseClient<Database>()
const {
  activities,
  busy,
  completeActivity,
  getElapsedSeconds,
  loading,
  refresh,
  today
} = useActivityTimer()

const selectedDate = ref(today.value)
const selectedEndDate = ref(today.value)
const search = ref('')
const selectedCategory = ref<ActivityCategory | 'Semua'>('Semua')
const selectedStatus = ref<ActivityStatus | 'Semua'>('Semua')
const manualDialogOpen = ref(false)
const activityToDelete = ref<ActivityWithSessions | null>(null)
const deletePending = ref(false)
const deleteErrorMessage = ref('')
const { showNotification } = useAppNotification()
const categoryOptions: Array<ActivityCategory | 'Semua'> = ['Semua', ...activityCategories]
const invalidDateRange = computed(() => selectedEndDate.value < selectedDate.value)
watch([selectedDate, selectedEndDate], () => {
  if (invalidDateRange.value) showNotification('Tanggal akhir harus sama atau setelah tanggal awal.', 'error')
})
watch(deleteErrorMessage, (message) => {
  if (message) showNotification(message, 'error')
}, { flush: 'sync' })
const deleteDialogOpen = computed({
  get: () => activityToDelete.value !== null,
  set: (open) => {
    if (!open && !deletePending.value) {
      activityToDelete.value = null
      deleteErrorMessage.value = ''
    }
  }
})

const filteredActivities = computed(() =>
  activities.value
    .filter((activity) =>
      !invalidDateRange.value
      && activity.activity_date >= selectedDate.value
      && activity.activity_date <= selectedEndDate.value
    )
    .filter((activity) => selectedCategory.value === 'Semua' || activity.category === selectedCategory.value)
    .filter((activity) => selectedStatus.value === 'Semua' || activity.status === selectedStatus.value)
    .filter((activity) =>
      `${activity.title} ${activity.target_area} ${activity.category}`.toLowerCase().includes(search.value.toLowerCase())
    )
    .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime())
)

function onManualSaved() {
  void refresh()
}

function requestDelete(activity: ActivityWithSessions) {
  if (deletePending.value) return
  deleteErrorMessage.value = ''
  activityToDelete.value = activity
}

async function confirmDelete() {
  const activity = activityToDelete.value
  if (!activity || deletePending.value) return

  deletePending.value = true
  deleteErrorMessage.value = ''

  try {
    const { error } = await supabase.rpc('delete_activity', {
      p_activity_id: activity.id
    })

    if (error) {
      console.error('[history] Failed to delete activity', error)
      deleteErrorMessage.value = 'Aktivitas belum berhasil dihapus. Coba lagi.'
      return
    }

    activityToDelete.value = null
    void refresh()
  } catch (error) {
    console.error('[history] Unexpected activity deletion error', error)
    deleteErrorMessage.value = 'Koneksi terputus. Aktivitas belum berhasil dihapus.'
  } finally {
    deletePending.value = false
  }
}

function chooseCategory(category: ActivityCategory | 'Semua') {
  selectedCategory.value = category
}

function notifyResumeOnDashboard() {
  showNotification('Melanjutkan aktivitas yang tertunda hanya bisa dilakukan di halaman Dashboard.', 'info')
}

async function completeFromHistory(activity: ActivityWithSessions) {
  const success = await completeActivity(activity.id)
  if (success) {
    showNotification(`Aktivitas "${activity.title}" ditandai selesai.`, 'success')
  }
}
</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <p class="text-sm font-medium text-[#4D79A8]">Catatan kerja</p>
        <h1 class="mt-1 text-2xl font-bold tracking-tight text-[#223A5E] sm:text-3xl">Riwayat aktivitas</h1>
        <p class="mt-2 text-sm text-[#4D79A8]">Lihat sesi kerja dan rentang waktu yang tercatat.</p>
      </div>
      <Button class="h-10 rounded-full bg-[#223A5E] px-4 hover:bg-[#355982]" @click="manualDialogOpen = true">
        <Plus class="size-4" />
        Catat manual
      </Button>
    </header>

    <Card class="rounded-3xl border-[#D0E1F2] bg-white shadow-sm">
      <CardContent class="space-y-5 p-4 sm:p-6">
        <div class="grid grid-cols-1 gap-3 md:grid-cols-[1fr_1.5fr_auto]">
          <div class="grid grid-cols-1 gap-2 min-[380px]:grid-cols-2">
            <div class="relative">
              <CalendarDays class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#6E9ECC]" />
              <Input v-model="selectedDate" type="date" class="rounded-full pl-10" aria-label="Dari tanggal" />
            </div>
            <div class="relative">
              <CalendarDays class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#6E9ECC]" />
              <Input v-model="selectedEndDate" type="date" class="rounded-full pl-10" aria-label="Sampai tanggal" />
            </div>
          </div>
          <div class="relative">
            <Search class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#6E9ECC]" />
            <Input v-model="search" class="rounded-full pl-10" placeholder="Cari aktivitas atau area…" />
          </div>
          <div class="relative">
            <SlidersHorizontal class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#6E9ECC]" />
            <select v-model="selectedStatus" class="h-10 w-full rounded-full border border-input bg-white pl-10 pr-4 text-sm text-[#355982]">
              <option value="Semua">Semua status</option>
              <option value="in_progress">Sedang berjalan</option>
              <option value="on_hold">Tertunda</option>
              <option value="done">Selesai</option>
            </select>
          </div>
        </div>

        <div class="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          <Button
            v-for="category in categoryOptions"
            :key="category"
            size="sm"
            :variant="selectedCategory === category ? 'default' : 'outline'"
            class="shrink-0 rounded-full"
            :class="selectedCategory === category ? 'bg-[#223A5E] hover:bg-[#355982]' : 'border-[#D0E1F2] text-[#355982]'"
            @click="chooseCategory(category)"
          >
            {{ category }}
          </Button>
        </div>
      </CardContent>
    </Card>

    <div class="flex items-center justify-between gap-3">
      <div>
        <h2 class="font-semibold text-[#223A5E]">
          <template v-if="selectedDate === selectedEndDate">
            {{ formatDate(new Date(`${selectedDate}T12:00:00`)) }}
          </template>
          <template v-else>
            {{ formatDate(new Date(`${selectedDate}T12:00:00`), { day: 'numeric', month: 'short' }) }}
            –
            {{ formatDate(new Date(`${selectedEndDate}T12:00:00`)) }}
          </template>
        </h2>
        <p class="mt-1 text-xs text-[#6E9ECC]">{{ filteredActivities.length }} aktivitas ditemukan</p>
      </div>
      <span class="hidden items-center gap-1.5 text-xs text-[#6E9ECC] sm:flex">
        <Clock3 class="size-3.5" />
        Waktu lokal perangkat
      </span>
    </div>

    <div v-if="loading && !activities.length" class="rounded-3xl border border-[#D0E1F2] bg-white py-12 text-center text-sm text-[#6E9ECC]">
      Memuat riwayat…
    </div>
    <div v-else-if="!filteredActivities.length" class="rounded-3xl border border-dashed border-[#9FC0E3] bg-white px-4 py-12 text-center">
      <Clock3 class="mx-auto size-8 text-[#6E9ECC]" />
      <p class="mt-3 font-semibold text-[#223A5E]">Belum ada aktivitas pada tanggal ini</p>
      <p class="mt-1 text-sm text-[#4D79A8]">Ubah filter atau tambahkan catatan manual.</p>
    </div>
    <div v-else class="space-y-3">
      <ActivityCard
        v-for="activity in filteredActivities"
        :key="activity.id"
        :activity="activity"
        :elapsed-seconds="getElapsedSeconds(activity)"
        :busy="busy"
        :editable="true"
        :deletable="true"
        @resume="notifyResumeOnDashboard"
        @complete="completeFromHistory(activity)"
        @updated="onManualSaved"
        @delete="requestDelete"
      />
    </div>

    <SessionEditDialog v-model:open="manualDialogOpen" mode="manual" @saved="onManualSaved" />

    <Dialog v-model:open="deleteDialogOpen">
      <DialogContent class="rounded-3xl sm:max-w-md" :show-close-button="!deletePending">
        <DialogHeader>
          <DialogTitle class="text-[#223A5E]">Hapus aktivitas?</DialogTitle>
          <DialogDescription>
            Aktivitas <span class="font-semibold">{{ activityToDelete?.title }}</span> beserta seluruh sesi waktunya akan dihapus permanen. Preset tersimpan tetap aman.
          </DialogDescription>
        </DialogHeader>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            class="rounded-full"
            :disabled="deletePending"
            @click="deleteDialogOpen = false"
          >
            Batal
          </Button>
          <Button
            type="button"
            class="rounded-full bg-red-600 text-white hover:bg-red-700"
            :disabled="deletePending || !activityToDelete"
            @click="confirmDelete"
          >
            {{ deletePending ? 'Menghapus…' : 'Hapus aktivitas' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
