<script setup lang="ts">
import { Boxes, ClipboardCheck, Package, PenTool, Plus, Send, ShieldCheck, Truck } from '@lucide/vue'
import type { Component } from 'vue'
import type { ActivityPreset } from '~/types/database'

defineProps<{ presets: ActivityPreset[]; busy?: boolean }>()

const emit = defineEmits<{
  start: [preset: ActivityPreset]
  custom: []
}>()

function iconFor(preset: ActivityPreset) {
  const icons: Record<string, Component> = {
    ShieldCheck,
    PenTool,
    Truck,
    Send,
    ClipboardCheck,
    Boxes,
    Package
  }

  return icons[preset.icon] ?? Package
}
</script>

<template>
  <div class="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2 sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible md:grid-cols-3 xl:grid-cols-4">
    <button
      v-for="preset in presets"
      :key="preset.id"
      type="button"
      class="group flex w-[88px] shrink-0 flex-col items-center gap-2 rounded-2xl px-1 py-2 text-center transition hover:bg-[#F3F8FD] disabled:opacity-50 sm:w-auto"
      :disabled="busy"
      @click="emit('start', preset)"
    >
      <span class="grid size-14 place-items-center rounded-full bg-[#E6F0FA] text-[#223A5E] transition group-hover:bg-[#D0E1F2]">
        <component :is="iconFor(preset)" class="size-5" />
      </span>
      <span class="line-clamp-2 text-xs font-medium leading-4 text-[#355982]">{{ preset.title }}</span>
    </button>
    <button
      type="button"
      class="group flex w-[88px] shrink-0 flex-col items-center gap-2 rounded-2xl px-1 py-2 text-center transition hover:bg-[#F3F8FD] sm:w-auto"
      @click="emit('custom')"
    >
      <span class="grid size-14 place-items-center rounded-full border border-dashed border-[#9FC0E3] bg-white text-[#4D79A8] transition group-hover:border-[#355982] group-hover:text-[#223A5E]">
        <Plus class="size-5" />
      </span>
      <span class="text-xs font-medium leading-4 text-[#355982]">Aktivitas lain</span>
    </button>
  </div>
</template>
