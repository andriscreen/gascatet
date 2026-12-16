<script setup lang="ts">
import { Activity, ChartNoAxesColumnIncreasing, Clock3, House, LogOut, Settings2 } from '@lucide/vue'

const route = useRoute()
const supabase = useSupabaseClient()
const user = useSupabaseUser()
const { profile } = useActivityTimer()
const signOutError = ref('')

const links = computed(() => {
  const baseLinks = [
    { label: 'Hari ini', mobileLabel: 'Hari ini', to: '/', icon: House },
    { label: 'Riwayat', mobileLabel: 'Riwayat', to: '/history', icon: Clock3 },
    { label: 'Rekap', mobileLabel: 'Rekap', to: '/reports', icon: ChartNoAxesColumnIncreasing },
    { label: 'Preset & Profil', mobileLabel: 'Profil', to: '/settings', icon: Settings2 }
  ]

  if (profile.value?.role === 'spv') {
    baseLinks.splice(1, 0, {
      label: 'Pantauan',
      mobileLabel: 'Pantau',
      to: '/supervisor',
      icon: Activity
    })
  }

  return baseLinks
})

function isActive(path: string) {
  return route.path === path
}

async function signOut() {
  signOutError.value = ''
  const { error } = await supabase.auth.signOut()

  if (error) {
    signOutError.value = 'Gagal keluar. Periksa koneksi lalu coba lagi.'
    return
  }

  await navigateTo('/login')
}
</script>

<template>
  <aside class="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-white px-5 py-7 min-[1025px]:flex">
    <NuxtLink to="/" class="mb-10 flex items-center gap-3 px-2">
      <img src="/assets/img/gascatetlogo.png" alt="" class="size-10 shrink-0 object-contain" />
      <span>
        <span class="block text-2xl font-extrabold tracking-tight text-[#223A5E]">GasCatet</span>
      </span>
    </NuxtLink>

    <p class="mb-3 px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6E9ECC]">Menu utama</p>
    <nav class="space-y-1">
      <NuxtLink
        v-for="link in links"
        :key="link.to"
        :to="link.to"
        class="flex items-center gap-3 rounded-full px-4 py-3 text-sm font-medium transition-colors"
        :class="isActive(link.to) ? 'bg-[#223A5E] text-white shadow-sm' : 'text-[#355982] hover:bg-[#E6F0FA]'"
      >
        <component :is="link.icon" class="size-[18px]" />
        {{ link.label }}
      </NuxtLink>
    </nav>

    <div class="mt-auto">
      <p v-if="signOutError" class="mb-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{{ signOutError }}</p>
      <Button v-if="user" variant="ghost" class="w-full justify-start rounded-full text-[#355982]" @click="signOut">
        <LogOut class="size-4" />
        Keluar
      </Button>
      <NuxtLink
        v-else
        to="/login"
        class="flex w-full items-center rounded-full px-4 py-2 text-sm font-medium text-[#355982] transition-colors hover:bg-[#E6F0FA]"
      >
        Masuk ke akun
      </NuxtLink>
    </div>
  </aside>

  <nav
    aria-label="Navigasi utama"
    class="fixed inset-x-4 bottom-[calc(1rem_+_env(safe-area-inset-bottom,0px))] z-40 flex items-center justify-around rounded-full bg-[#223A5E] p-2 text-white shadow-[0_12px_40px_rgba(34,58,94,0.28)] min-[1025px]:hidden"
  >
    <NuxtLink
      v-for="link in links"
      :key="link.to"
      :to="link.to"
      class="flex min-w-0 flex-1 flex-col items-center gap-1 rounded-full px-1 py-2 text-[10px] font-medium transition-colors"
      :class="isActive(link.to) ? 'bg-white text-[#223A5E]' : 'text-white/75'"
    >
      <component :is="link.icon" class="size-[18px]" />
      <span class="max-w-full truncate">{{ link.mobileLabel }}</span>
    </NuxtLink>
  </nav>
</template>
