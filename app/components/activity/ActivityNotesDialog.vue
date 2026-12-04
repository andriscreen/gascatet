<script setup lang="ts">
import type { ActivityWithSessions, Database } from '~/types/database'
import { useAppNotification } from '~/composables/useAppNotification'

const props = defineProps<{ activity: ActivityWithSessions }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()
const supabase = useSupabaseClient<Database>()
const form = reactive({
  notes: props.activity.notes,
  blocker_note: props.activity.blocker_note
})
const pending = ref(false)
const errorMessage = ref('')
const { showNotification } = useAppNotification()

watch(errorMessage, (message) => {
  if (message) showNotification(message, 'error')
}, { flush: 'sync' })

async function submit() {
  if (pending.value) return

  pending.value = true
  errorMessage.value = ''

  try {
    const { error } = await supabase.rpc('update_activity_notes', {
      p_activity_id: props.activity.id,
      p_notes: form.notes.trim(),
      p_blocker_note: form.blocker_note.trim()
    })

    if (error) {
      errorMessage.value = 'Catatan atau kendala belum tersimpan. Coba lagi.'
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
        <DialogTitle class="text-[#223A5E]">Edit catatan aktivitas</DialogTitle>
        <DialogDescription>{{ activity.title }}</DialogDescription>
      </DialogHeader>

      <form class="space-y-4" @submit.prevent="submit">
        <div class="space-y-2">
          <Label for="activity-notes">Catatan (opsional)</Label>
          <Textarea id="activity-notes" v-model="form.notes" rows="3" />
        </div>
        <div class="space-y-2">
          <Label for="activity-blocker-note">Kendala (opsional)</Label>
          <Textarea id="activity-blocker-note" v-model="form.blocker_note" rows="3" />
        </div>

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
