<script setup lang="ts">
import AppFooter from '~/components/layout/AppFooter.vue'
import AppNotificationDialog from '~/components/layout/AppNotificationDialog.vue'
import AppNavigation from '~/components/layout/AppNavigation.vue'
import ActivityTimerAlert from '~/components/layout/ActivityTimerAlert.vue'

const user = useSupabaseUser()
</script>

<template>
  <div class="min-h-screen bg-background">
    <AppNotificationDialog />
    <ActivityTimerAlert />
    <AppNavigation />
    <main class="min-h-screen px-4 pb-[calc(7rem_+_env(safe-area-inset-bottom,0px))] pt-5 sm:px-6 min-[1025px]:ml-64 min-[1025px]:px-8 min-[1025px]:pb-10 min-[1025px]:pt-8">
      <div class="mx-auto w-full min-w-0 max-w-6xl">
        <div
          v-if="!user"
          role="status"
          class="mb-5 flex flex-col gap-2 rounded-2xl border border-[#9FC0E3] bg-[#F3F8FD] p-4 text-sm text-[#223A5E] sm:flex-row sm:items-center sm:justify-between"
        >
          <p>Halaman terbuka tanpa login. Data dan aksi yang tersimpan di Supabase memerlukan sesi akun.</p>
          <NuxtLink to="/login" class="shrink-0 font-semibold underline underline-offset-4">
            Masuk ke akun
          </NuxtLink>
        </div>
        <slot />
        <AppFooter />
      </div>
    </main>
  </div>
</template>
