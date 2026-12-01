<script setup lang="ts">
import { isDark, toggleTheme } from "../theme";
</script>

<template>
  <button
    type="button"
    class="rounded-full border border-line p-2 text-ink transition hover:bg-surface-muted"
    :aria-label="isDark ? 'Passer en thème clair' : 'Passer en thème sombre'"
    :title="isDark ? 'Thème clair' : 'Thème sombre'"
    @click="toggleTheme"
  >
    <!-- Both icons are always in the DOM; CSS decides which one shows, so the
         button never reflows when the theme changes. -->
    <svg
      v-if="!isDark"
      class="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" />
    </svg>
    <svg
      v-else
      class="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      aria-hidden="true"
    >
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  </button>
</template>
