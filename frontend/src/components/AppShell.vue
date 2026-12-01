<script setup lang="ts">
import { onBeforeUnmount, onMounted } from "vue";

import { refreshBasketHint } from "../navigation";
import AppFooter from "../components/AppFooter.vue";
import AppHeader from "../components/AppHeader.vue";

/**
 * Application shell.
 *
 * Header and footer are rendered once here rather than repeated in every view,
 * which is what makes the navigation consistent and the footer reachable by
 * scrolling on every page. Views are plain content between the two.
 */

// The navbar needs to know whether this device already has an order, so an
// anonymous visitor (ADR-10) keeps a way back to "Mes paniers". Re-checked when
// the tab regains focus, which covers coming back from another window.
function onFocus() {
  void refreshBasketHint();
}

onMounted(() => {
  void refreshBasketHint();
  window.addEventListener("focus", onFocus);
});

onBeforeUnmount(() => {
  window.removeEventListener("focus", onFocus);
});
</script>

<template>
  <div class="flex min-h-screen flex-col bg-surface text-ink">
    <AppHeader />
    <main class="flex-1">
      <router-view />
    </main>
    <AppFooter />
  </div>
</template>
