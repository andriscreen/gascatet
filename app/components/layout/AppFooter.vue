<script setup lang="ts">
const year = new Date().getFullYear()
</script>

<template>
  <footer class="mt-10 flex flex-col items-center justify-center gap-1 border-t border-[#D0E1F2] pt-5 text-center text-xs text-[#6E9ECC] sm:flex-row sm:gap-2">
    <span>© {{ year }} GasCatet. All rights reserved.</span>
    <a
      href="https://andriirawan.web.id/"
      target="_blank"
      rel="noopener noreferrer"
      class="font-medium text-[#355982] hover:underline"
    >
      Part of Andri Digital
    </a>
  </footer>
</template>
