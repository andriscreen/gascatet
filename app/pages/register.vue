<script setup lang="ts">
import { ArrowRight, Eye, EyeOff, LoaderCircle } from '@lucide/vue'
import { useAppNotification } from '~/composables/useAppNotification'

definePageMeta({ layout: 'auth' })

const supabase = useSupabaseClient()
const fullName = ref('')
const email = ref('')
const password = ref('')
const passwordVisible = ref(false)
const pending = ref(false)
const errorMessage = ref('')
const successMessage = ref('')
const { showNotification } = useAppNotification()

watch(errorMessage, (message) => {
  if (message) showNotification(message, 'error')
}, { flush: 'sync' })

watch(successMessage, (message) => {
  if (message) showNotification(message, 'success')
}, { flush: 'sync' })

function getSignupErrorMessage(error: { message: string; code?: string; status?: number }) {
  const message = error.message.toLowerCase()
  const code = error.code?.toLowerCase() ?? ''

  if (code === 'email_exists' || code === 'user_already_exists' || message.includes('already')) {
    return 'Email ini sudah terdaftar. Silakan masuk.'
  }

  if (message.includes('database error saving new user')) {
    return 'Database Supabase belum siap. Terapkan migration GasCatet ke project yang digunakan aplikasi, lalu coba lagi.'
  }

  if (code === 'weak_password' || message.includes('password') && message.includes('weak')) {
    return 'Kata sandi belum memenuhi persyaratan keamanan Supabase.'
  }

  if (code === 'invalid_email' || message.includes('invalid email')) {
    return 'Format email belum valid. Periksa kembali alamat email.'
  }

  if (error.status === 429 || code.includes('rate_limit')) {
    return 'Terlalu banyak percobaan. Tunggu sebentar sebelum mencoba lagi.'
  }

  const details = [error.status ? `HTTP ${error.status}` : '', error.code ?? ''].filter(Boolean).join(', ')
  return details
    ? `Pendaftaran ditolak Supabase (${details}). Periksa konfigurasi dan log Auth Supabase.`
    : 'Pendaftaran ditolak Supabase. Periksa konfigurasi dan log Auth Supabase.'
}

async function submit() {
  errorMessage.value = ''
  successMessage.value = ''

  if (fullName.value.trim().length < 2) {
    errorMessage.value = 'Nama minimal terdiri dari 2 karakter.'
    return
  }

  if (password.value.length < 8) {
    errorMessage.value = 'Kata sandi minimal 8 karakter.'
    return
  }

  pending.value = true
  try {
    const { data, error } = await supabase.auth.signUp({
      email: email.value.trim(),
      password: password.value,
      options: { data: { full_name: fullName.value.trim() } }
    })

    if (error) {
      console.error('[register] Supabase signup failed', {
        code: error.code,
        status: error.status
      })
      errorMessage.value = getSignupErrorMessage(error)
      return
    }

    if (data.session) {
      await navigateTo('/')
      return
    }

    successMessage.value = 'Akun berhasil dibuat. Cek email untuk konfirmasi sebelum masuk.'
  } catch (error) {
    console.error('[register] Unexpected signup error', error)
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
    <div class="p-6 sm:p-8">
      <form class="space-y-5" @submit.prevent="submit">
        <div class="space-y-2">
          <Label for="full-name" class="text-[#F3F8FD]">Nama lengkap</Label>
          <Input id="full-name" v-model="fullName" autocomplete="name" placeholder="Nama kamu" required />
        </div>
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
              autocomplete="new-password"
              class="password-toggle-input pr-12"
              minlength="8"
              placeholder="Minimal 8 karakter"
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
            <span>{{ pending ? 'Membuat akun…' : 'Buat akun' }}</span>
            <ArrowRight v-if="!pending" class="size-4" />
          </Button>
      </form>

      <p class="mt-6 text-center text-sm text-[#D0E1F2]">
        Sudah punya akun?
        <NuxtLink to="/login" class="font-semibold text-white hover:underline">Masuk</NuxtLink>
      </p>
    </div>
  </Card>
</template>
