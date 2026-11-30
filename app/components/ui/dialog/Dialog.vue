<script setup lang="ts">
import { DialogRoot } from "reka-ui"

const open = defineModel<boolean>('open')
</script>

<template>
  <DialogRoot
    v-slot="slotProps"
    data-slot="dialog"
    v-bind="$attrs"
    :open="open"
    @update:open="open = $event"
  >
    <slot v-bind="slotProps" />
  </DialogRoot>
</template>
