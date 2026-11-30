import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  app: {
    head: {
      link: [{ rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' }]
    }
  },
  css: ['~/assets/css/tailwind.css'],
  modules: ['@nuxtjs/supabase', 'shadcn-nuxt'],
  supabase: {
    redirect: false,
    types: '~/types/database.ts',
    key:
      process.env.NUXT_PUBLIC_SUPABASE_KEY
      || process.env.NUXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
      || process.env.SUPABASE_KEY
      || process.env.SUPABASE_PUBLISHABLE_KEY
  },
  shadcn: {
    prefix: '',
    componentDir: '@/components/ui'
  },
  vite: {
    plugins: [tailwindcss()],
    ssr: {
      noExternal: ['@lucide/vue']
    }
  }
})
