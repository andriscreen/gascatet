<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { cn } from "cn"
import { DialogDescription } from "reka-ui"

const props = defineProps<{ class?: HTMLAttributes["class"]; id?: string }>()
</script>

<template>
  <DialogDescription
    data-slot="dialog-description"
    v-bind="{ id: props.id, ...$attrs }"
    :class="cn('text-muted-foreground text-sm', props.class)"
  >
    <slot />
  </DialogDescription>
</template>
