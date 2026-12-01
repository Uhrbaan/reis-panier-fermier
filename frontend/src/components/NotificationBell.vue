<script setup lang="ts">
// Notification bell (`C3-F2`, `T1.4`).
//
// Deliberately not gated on authentication: the server resolves the recipient
// from the JWT or from the guest session cookie (`ADR-10`), so an anonymous
// visitor who placed a basket can also be told that the producer changed their
// offer. Hiding the bell until sign-up would make the guest experience
// second-class for no reason.
//
// A notification about a basket is actionable: clicking it opens the page where
// the recipient can do something about it (the producer's orders, or the
// client's baskets), and marks the notification read.

import { onBeforeUnmount, onMounted, ref } from "vue";
import { useRouter } from "vue-router";

import {
  fetchNotifications,
  markNotificationRead,
  type Notification,
} from "../api";
import { isFarmer } from "../navigation";

const emit = defineEmits<{
  /** Emitted once a navigation was triggered, so the header can close menus. */
  navigate: [];
}>();

const router = useRouter();

const open = ref(false);
const notifications = ref<Notification[]>([]);
const unreadCount = ref(0);
const loading = ref(false);

/** Polling interval. Notifications are written synchronously server-side. */
const REFRESH_MS = 30_000;

let timer: number | undefined;

async function refresh() {
  loading.value = true;

  try {
    const data = await fetchNotifications();
    notifications.value = data.notifications;
    unreadCount.value = data.unreadCount;
  } catch {
    // A bell that cannot refresh must not break the page it sits on.
  } finally {
    loading.value = false;
  }
}

async function toggle() {
  open.value = !open.value;
  if (open.value) await refresh();
}

/**
 * Where a notification leads.
 *
 * The API gives a `basketId` but not the role of the recipient; the navbar
 * knows the current role, so a producer is sent to the orders they must act on
 * and everyone else to their own baskets. Without a basket the notification is
 * informational and stays put.
 */
function targetFor(notification: Notification): string | null {
  if (notification.basketId === null) return null;
  return isFarmer.value ? "/producteur/commandes" : "/mes-paniers";
}

async function openNotification(notification: Notification) {
  const target = targetFor(notification);

  if (!notification.isRead) {
    try {
      unreadCount.value = await markNotificationRead(notification.id);
      notifications.value = notifications.value.map((n) =>
        n.id === notification.id ? { ...n, isRead: true } : n
      );
    } catch {
      // Leave the badge as it is; the next refresh will reconcile it.
    }
  }

  if (target) {
    open.value = false;
    emit("navigate");
    await router.push(target);
  }
}

onMounted(() => {
  void refresh();
  timer = window.setInterval(() => void refresh(), REFRESH_MS);
});

onBeforeUnmount(() => {
  if (timer !== undefined) window.clearInterval(timer);
});
</script>

<template>
  <div class="relative">
    <button
      type="button"
      class="relative rounded-lg border border-line px-2.5 py-2 text-sm transition hover:bg-surface-muted"
      :aria-label="`Notifications${unreadCount > 0 ? ` (${unreadCount} non lues)` : ''}`"
      :aria-expanded="open"
      @click="toggle"
    >
      <svg
        class="h-4 w-4"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        aria-hidden="true"
      >
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.7 21a2 2 0 0 1-3.4 0" />
      </svg>
      <span
        v-if="unreadCount > 0"
        class="absolute -right-1 -top-1 inline-flex min-w-4.5 items-center justify-center rounded-full bg-honey-400 px-1 text-[10px] font-bold text-brand-900"
      >
        {{ unreadCount > 9 ? "9+" : unreadCount }}
      </span>
    </button>

    <div
      v-if="open"
      class="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-xl border border-line bg-surface-raised shadow-lg"
    >
      <p class="border-b border-line px-3 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
        Notifications
      </p>

      <p v-if="loading" class="px-3 py-3 text-sm text-ink-muted">Chargement…</p>
      <p v-else-if="notifications.length === 0" class="px-3 py-3 text-sm text-ink-muted">
        Aucune notification pour le moment.
      </p>

      <ul v-else class="max-h-80 divide-y divide-[color:var(--color-line)] overflow-y-auto">
        <li v-for="notification in notifications" :key="notification.id">
          <button
            type="button"
            class="flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left text-sm transition hover:bg-surface-muted"
            @click="openNotification(notification)"
          >
            <span
              :class="notification.isRead ? 'text-ink-muted' : 'font-semibold text-ink'"
            >
              {{ notification.message }}
            </span>
            <span class="text-xs text-ink-muted">{{ notification.createdAt }}</span>
          </button>
        </li>
      </ul>
    </div>
  </div>
</template>
