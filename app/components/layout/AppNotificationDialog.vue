<script setup lang="ts">
import { useAppNotification } from '~/composables/useAppNotification'

const { notification, isOpen, showNotification, dismissNotification } = useAppNotification()
const activityError = useState<string>('activity-timer-error', () => '')
const open = computed({
  get: () => isOpen.value,
  set: (value: boolean) => {
    if (!value) dismissNotification()
  }
})

watch(activityError, (message) => {
  if (message) showNotification(message, 'error')
}, { flush: 'sync' })
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="rounded-3xl sm:max-w-md">
      <DialogHeader>
        <DialogTitle :class="notification?.type === 'success' ? 'text-[#223A5E]' : 'text-red-700'">
          {{ notification?.type === 'success' ? 'Berhasil' : 'Terjadi kesalahan' }}
        </DialogTitle>
        <DialogDescription>{{ notification?.message }}</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button
          class="rounded-full"
          :class="notification?.type === 'success'
            ? 'bg-[#223A5E] hover:bg-[#355982]'
            : 'bg-red-700 hover:bg-red-800'"
          @click="dismissNotification"
        >
          Tutup
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
