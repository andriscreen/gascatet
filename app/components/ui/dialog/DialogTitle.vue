<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { cn } from "cn"
import { DialogTitle } from "reka-ui"

const props = defineProps<{ class?: HTMLAttributes["class"]; id?: string }>()
</script>

<template>
  <DialogTitle
    data-slot="dialog-title"
    v-bind="{ id: props.id, ...$attrs }"
    :class="cn('text-lg leading-none font-semibold', props.class)"
  >
    <slot />
  </DialogTitle>
</template>
