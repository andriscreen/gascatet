const authRoutes = ['/login', '/register']

export default defineNuxtRouteMiddleware((to) => {
  const session = useSupabaseSession()

  if (authRoutes.includes(to.path)) {
    if (session.value) return navigateTo('/')
    return
  }

  if (!session.value) return navigateTo('/login')
})
