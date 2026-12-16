<script setup lang="ts">
import { ArrowRight, Eye, EyeOff, LoaderCircle } from '@lucide/vue'
import { useAppNotification } from '~/composables/useAppNotification'

definePageMeta({ layout: 'auth' })

const supabase = useSupabaseClient()
const email = ref('')
const password = ref('')
const passwordVisible = ref(false)
const pending = ref(false)
const errorMessage = ref('')
const { showNotification } = useAppNotification()

watch(errorMessage, (message) => {
  if (message) showNotification(message, 'error')
}, { flush: 'sync' })

async function submit() {
  errorMessage.value = ''

  if (!email.value.trim() || !password.value) {
    errorMessage.value = 'Isi email dan kata sandi terlebih dahulu.'
    return
  }

  pending.value = true
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.value.trim(),
      password: password.value
    })

    if (error) {
      errorMessage.value = error.message.toLowerCase().includes('invalid')
        ? 'Email atau kata sandi belum sesuai.'
        : 'Belum berhasil masuk. Periksa koneksi lalu coba lagi.'
      return
    }

    const { data: profileData } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', data.user.id)
      .maybeSingle()

    await navigateTo(profileData?.role === 'spv' ? '/supervisor' : '/')
  } catch {
    errorMessage.value = 'Koneksi terputus. Periksa jaringan lalu coba lagi.'
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <Card
    class="overflow-hidden rounded-3xl border-border bg-cover bg-center text-white shadow-[0_24px_70px_rgba(34,58,94,0.12)]"
    style="background-image: linear-gradient(120deg, rgba(34, 58, 94, 0.72), rgba(34, 58, 94, 0.86)), url('/assets/img/backgorund.png')"
  >
    <section class="p-6 sm:p-8">
      <h2 class="text-2xl font-bold tracking-tight text-white">Masuk ke akunmu</h2>

      <form class="mt-7 space-y-5" @submit.prevent="submit">
        <div class="space-y-2">
          <Label for="email" class="text-[#F3F8FD]">Email</Label>
          <Input id="email" v-model="email" type="email" autocomplete="email" placeholder="nama@email.com" required />
        </div>
        <div class="space-y-2">
          <Label for="password" class="text-[#F3F8FD]">Kata sandi</Label>
          <div class="relative">
            <Input
              id="password"
              v-model="password"
              :type="passwordVisible ? 'text' : 'password'"
              autocomplete="current-password"
              class="password-toggle-input pr-12"
              placeholder="Masukkan kata sandi"
              required
            />
            <button
              type="button"
              class="absolute inset-y-0 right-3 grid place-items-center text-[#4D79A8]"
              :aria-label="passwordVisible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'"
              @click="passwordVisible = !passwordVisible"
            >
              <EyeOff v-if="passwordVisible" class="size-4" />
              <Eye v-else class="size-4" />
            </button>
          </div>
        </div>

          <Button
            type="submit"
            class="h-11 w-full rounded-full bg-white text-[#223A5E] hover:bg-[#F3F8FD] border border-[#D0E1F2] transition-colors"
            :disabled="pending"
          >
            <LoaderCircle v-if="pending" class="size-4 animate-spin" />
            <span>{{ pending ? 'Memeriksa akun…' : 'Masuk' }}</span>
            <ArrowRight v-if="!pending" class="size-4" />
          </Button>
      </form>

      <p class="mt-6 text-center text-sm text-[#D0E1F2]">
        Belum punya akun?
        <NuxtLink to="/register" class="font-semibold text-white hover:underline">Daftar sekarang</NuxtLink>
      </p>
    </section>
  </Card>
</template>
