<script setup lang="ts">
import type { ActivityCategory, ActivitySession, ActivityWithSessions, Database } from '~/types/database'
import { activityCategories } from '~/utils/activity'

const props = defineProps<{
  mode: 'manual' | 'edit'
  session?: ActivitySession | null
  activity?: ActivityWithSessions | null
}>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()
const supabase = useSupabaseClient<Database>()

function toLocalInput(value: Date | string) {
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

const form = reactive({
  title: '',
  category: 'Lainnya' as ActivityCategory,
  target_area: 'Gudang',
  started_at: '',
  ended_at: '',
  quantity: '',
  unit: 'sesi',
  notes: '',
  blocker_note: ''
})
const pending = ref(false)
const errorMessage = ref('')

watch(open, (isOpen) => {
  if (!isOpen) return

  errorMessage.value = ''
  if (props.mode === 'edit' && props.session) {
    form.started_at = toLocalInput(props.session.started_at)
    form.ended_at = props.session.ended_at ? toLocalInput(props.session.ended_at) : ''
    return
  }

  const end = new Date()
  const start = new Date(end.getTime() - 30 * 60_000)
  form.title = ''
  form.category = 'Lainnya'
  form.target_area = 'Gudang'
  form.started_at = toLocalInput(start)
  form.ended_at = toLocalInput(end)
  form.quantity = ''
  form.unit = 'sesi'
  form.notes = ''
  form.blocker_note = ''
})

async function submit() {
  errorMessage.value = ''
  const startedAt = new Date(form.started_at)
  const endedAt = new Date(form.ended_at)

  if (!form.started_at || !form.ended_at || Number.isNaN(startedAt.getTime()) || Number.isNaN(endedAt.getTime())) {
    errorMessage.value = 'Pilih waktu mulai dan selesai yang valid.'
    return
  }

  if (endedAt <= startedAt) {
    errorMessage.value = 'Waktu selesai harus setelah waktu mulai.'
    return
  }

  if (props.mode === 'manual') {
    const quantity = form.quantity ? Number(form.quantity) : null
    if (form.title.trim().length < 2) {
      errorMessage.value = 'Nama aktivitas minimal 2 karakter.'
      return
    }
    if (quantity !== null && (!Number.isInteger(quantity) || quantity < 0)) {
      errorMessage.value = 'Jumlah harus berupa bilangan bulat nol atau lebih.'
      return
    }
  }

  pending.value = true
  try {
    const result = props.mode === 'edit' && props.session
      ? await supabase.rpc('update_activity_session_time', {
          p_session_id: props.session.id,
          p_started_at: startedAt.toISOString(),
          p_ended_at: endedAt.toISOString(),
          p_activity_date: form.started_at.slice(0, 10)
        })
      : await supabase.rpc('add_manual_activity', {
          p_title: form.title.trim(),
          p_category: form.category,
          p_target_area: form.target_area.trim() || 'Gudang',
          p_started_at: startedAt.toISOString(),
          p_ended_at: endedAt.toISOString(),
          p_quantity: form.quantity ? Number(form.quantity) : null,
          p_unit: form.unit.trim() || 'sesi',
          p_notes: form.notes.trim(),
          p_blocker_note: form.blocker_note.trim(),
          p_activity_date: form.started_at.slice(0, 10)
        })

    if (result.error) {
      errorMessage.value = result.error.message.toLowerCase().includes('overlap')
        ? 'Rentang waktu bertabrakan dengan sesi aktivitas lain.'
        : 'Perubahan belum tersimpan. Periksa data dan coba lagi.'
      return
    }

    open.value = false
    emit('saved')
  } catch {
    errorMessage.value = 'Koneksi terputus. Periksa jaringan lalu coba lagi.'
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[90dvh] overflow-y-auto rounded-3xl sm:max-w-lg">
      <DialogHeader>
        <DialogTitle class="text-[#223A5E]">
          {{ mode === 'manual' ? 'Catat aktivitas manual' : 'Atur waktu sesi' }}
        </DialogTitle>
        <DialogDescription>
          {{ mode === 'manual' ? 'Tambahkan aktivitas yang belum sempat tercatat.' : activity?.title }}
        </DialogDescription>
      </DialogHeader>

      <form class="space-y-4" @submit.prevent="submit">
        <template v-if="mode === 'manual'">
          <div class="space-y-2">
            <Label for="manual-title">Nama aktivitas</Label>
            <Input id="manual-title" v-model="form.title" minlength="2" required placeholder="Contoh: Pengecekan stok" />
          </div>
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="space-y-2">
              <Label for="manual-category">Kategori</Label>
              <select id="manual-category" v-model="form.category" class="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-[#223A5E]">
                <option v-for="category in activityCategories" :key="category" :value="category">{{ category }}</option>
              </select>
            </div>
            <div class="space-y-2">
              <Label for="manual-area">Area kerja</Label>
              <Input id="manual-area" v-model="form.target_area" required />
            </div>
          </div>
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="space-y-2">
              <Label for="manual-quantity">Jumlah (opsional)</Label>
              <Input id="manual-quantity" v-model="form.quantity" type="number" min="0" />
            </div>
            <div class="space-y-2">
              <Label for="manual-unit">Satuan</Label>
              <Input id="manual-unit" v-model="form.unit" />
            </div>
          </div>
          <div class="space-y-2">
            <Label for="manual-notes">Catatan (opsional)</Label>
            <Textarea id="manual-notes" v-model="form.notes" rows="2" />
          </div>
          <div class="space-y-2">
            <Label for="manual-blocker">Kendala (opsional)</Label>
            <Textarea id="manual-blocker" v-model="form.blocker_note" rows="2" />
          </div>
        </template>

        <div class="grid gap-4 sm:grid-cols-2">
          <div class="space-y-2">
            <Label for="session-start">Mulai</Label>
            <Input id="session-start" v-model="form.started_at" type="datetime-local" required />
          </div>
          <div class="space-y-2">
            <Label for="session-end">Selesai</Label>
            <Input id="session-end" v-model="form.ended_at" type="datetime-local" required />
          </div>
        </div>

        <p
          v-if="errorMessage"
          role="alert"
          aria-live="polite"
          class="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {{ errorMessage }}
        </p>

        <DialogFooter>
          <Button type="button" variant="outline" class="rounded-full" @click="open = false">Batal</Button>
          <Button type="submit" class="rounded-full bg-[#223A5E] hover:bg-[#355982]" :disabled="pending">
            {{ pending ? 'Menyimpan…' : 'Simpan' }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
