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

const title = computed(() => {
  if (notification.value?.type === 'success') return 'Berhasil'
  if (notification.value?.type === 'info') return 'Informasi'
  return 'Terjadi kesalahan'
})
const isError = computed(() => notification.value?.type === 'error')
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="rounded-3xl sm:max-w-md">
      <DialogHeader>
        <DialogTitle :class="isError ? 'text-red-700' : 'text-[#223A5E]'">
          {{ title }}
        </DialogTitle>
        <DialogDescription>{{ notification?.message }}</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button
          class="rounded-full"
          :class="isError
            ? 'bg-red-700 hover:bg-red-800'
            : 'bg-[#223A5E] hover:bg-[#355982]'"
          @click="dismissNotification"
        >
          Tutup
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
