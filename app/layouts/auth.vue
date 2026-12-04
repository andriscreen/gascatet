<script setup lang="ts">
import AppFooter from '~/components/layout/AppFooter.vue'
import AppNotificationDialog from '~/components/layout/AppNotificationDialog.vue'
</script>

<template>
  <AppNotificationDialog />
  <main class="grid min-h-screen place-items-center bg-background px-4 py-10">
    <div class="w-full max-w-md">
      <NuxtLink to="/" class="mb-6 flex items-center justify-center gap-3">
        <img src="/assets/img/gascatetlogo.png" alt="" class="size-11 object-contain" />
        <span class="text-xl font-bold tracking-tight text-[#223A5E]">GasCatet</span>
      </NuxtLink>
      <slot />
      <AppFooter />
    </div>
  </main>
</template>
