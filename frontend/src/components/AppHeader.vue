<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import { clearSession, currentUser, isAuthenticated } from "../auth";
import {
  isAdmin,
  isFarmer,
  refreshBasketHint,
  resetBasketHint,
  showMyBaskets,
} from "../navigation";
import NotificationBell from "./NotificationBell.vue";
import ThemeToggle from "./ThemeToggle.vue";

/**
 * Top navigation (layout).
 *
 * Only the map, the bell and the session controls are always visible. The
 * role-specific entries appear when they are usable, so a visitor never sees a
 * dead link: producers get their space and orders, admins get the queue, and
 * "Mes paniers" appears once this device actually has an order (ADR-10).
 *
 * Hiding a link is a UI convenience only. Every protected endpoint is still
 * guarded server-side by `requireAuth` / `requireRole` (ADR-07).
 */

const router = useRouter();
const route = useRoute();

const menuOpen = ref(false);

const roleLabel = computed(() => {
  switch (currentUser.value?.role) {
    case "FARMER":
      return "Producteur";
    case "ADMIN":
      return "Administrateur";
    case "CLIENT":
      return "Client";
    default:
      return "";
  }
});

const initials = computed(() => {
  const name = currentUser.value?.name ?? "";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
});

function isActive(path: string): boolean {
  return route.path === path;
}

function logout() {
  clearSession();
  resetBasketHint();
  menuOpen.value = false;
  void router.push("/");
}

function goLogin() {
  if (route.path === "/connexion") return;
  void router.push({ path: "/connexion", query: { next: route.fullPath } });
}

// Close the menu on navigation, and whenever the session changes so a stale
// menu cannot survive a logout.
watch(() => route.fullPath, () => {
  menuOpen.value = false;
});
watch(isAuthenticated, () => {
  menuOpen.value = false;
  // Switching account changes which baskets "Mes paniers" would show, so the
  // hint must be re-read instead of kept from the previous session.
  void refreshBasketHint();
});

onMounted(() => {
  document.addEventListener("click", onDocumentClick);
});

onBeforeUnmount(() => {
  document.removeEventListener("click", onDocumentClick);
});

function onDocumentClick(event: MouseEvent) {
  if (!menuOpen.value) return;
  const target = event.target as HTMLElement | null;
  if (target && !target.closest("[data-user-menu]")) {
    menuOpen.value = false;
  }
}
</script>

<template>
  <header
    class="sticky top-0 z-30 border-b border-line bg-surface"
  >
    <div class="mx-auto flex max-w-7xl items-center gap-2 px-4 py-2.5 sm:gap-4">
      <!-- Brand -->
      <router-link to="/" class="flex shrink-0 items-center gap-2" aria-label="PanierFermier, accueil">
        <span
          class="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-600 text-base text-white shadow-sm"
          aria-hidden="true"
        >
          🌾
        </span>
        <span class="hidden text-lg font-bold tracking-tight text-ink sm:inline">
          Panier<span class="text-brand-600">Fermier</span>
        </span>
      </router-link>

      <!-- Primary navigation -->
      <nav class="ml-2 flex items-center gap-1 text-sm">
        <router-link
          to="/"
          class="rounded-lg px-3 py-1.5 transition hover:bg-surface-muted"
          :class="isActive('/') ? 'bg-brand-50 font-semibold text-brand-700' : 'text-ink-muted'"
        >
          Carte
        </router-link>
        <router-link
          v-if="showMyBaskets"
          to="/mes-paniers"
          class="rounded-lg px-3 py-1.5 transition hover:bg-surface-muted"
          :class="
            isActive('/mes-paniers') ? 'bg-brand-50 font-semibold text-brand-700' : 'text-ink-muted'
          "
        >
          Mes paniers
        </router-link>
        <router-link
          v-if="isFarmer"
          to="/producteur"
          class="rounded-lg px-3 py-1.5 transition hover:bg-surface-muted"
          :class="
            isActive('/producteur') ? 'bg-brand-50 font-semibold text-brand-700' : 'text-ink-muted'
          "
        >
          Mon espace
        </router-link>
        <router-link
          v-if="isFarmer"
          to="/producteur/commandes"
          class="rounded-lg px-3 py-1.5 transition hover:bg-surface-muted"
          :class="
            isActive('/producteur/commandes')
              ? 'bg-brand-50 font-semibold text-brand-700'
              : 'text-ink-muted'
          "
        >
          Commandes
        </router-link>
        <router-link
          v-if="isAdmin"
          to="/admin"
          class="rounded-lg px-3 py-1.5 transition hover:bg-surface-muted"
          :class="isActive('/admin') ? 'bg-brand-50 font-semibold text-brand-700' : 'text-ink-muted'"
        >
          Administration
        </router-link>
      </nav>

      <!-- Right side: bell, theme, session -->
      <div class="ml-auto flex items-center gap-1 sm:gap-2">
        <NotificationBell @navigate="menuOpen = false" />
        <ThemeToggle />

        <button
          v-if="!isAuthenticated"
          type="button"
          class="rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-brand-700"
          @click="goLogin"
        >
          Connexion
        </button>

        <!-- Avatar menu. A button + popover rather than a router view: the menu
             is part of the header's state, not a page. -->
        <div v-else class="relative" data-user-menu>
          <button
            type="button"
            class="flex items-center gap-2 rounded-lg border border-line px-2 py-1 text-sm transition hover:bg-surface-muted"
            :aria-expanded="menuOpen"
            aria-haspopup="menu"
            @click="menuOpen = !menuOpen"
          >
            <span
              class="flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-800"
              aria-hidden="true"
            >
              {{ initials }}
            </span>
            <span class="hidden text-ink sm:inline">{{ currentUser?.name }}</span>
            <svg
              class="h-3 w-3 text-ink-muted"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.5"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>

          <div
            v-if="menuOpen"
            role="menu"
            class="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-surface-raised shadow-lg"
          >
            <div class="border-b border-line px-3 py-2">
              <p class="text-sm font-semibold text-ink">{{ currentUser?.name }}</p>
              <p class="text-xs text-ink-muted">{{ roleLabel }} · {{ currentUser?.email }}</p>
            </div>
            <button
              type="button"
              role="menuitem"
              class="block w-full px-3 py-2 text-left text-sm text-ink transition hover:bg-surface-muted"
              @click="logout"
            >
              Se déconnecter
            </button>
          </div>
        </div>
      </div>
    </div>
  </header>
</template>
