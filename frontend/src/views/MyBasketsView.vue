<script setup lang="ts">
// "Mes paniers" — the client side of the negotiation (`C1-F4`, `T3.3`).
//
// The visitor only ever sees their own baskets: the server scopes the query by
// account or device session (ADR-10), so this view never filters anything itself.

import { onBeforeUnmount, onMounted, ref } from "vue";
import {
  basketStatusLabel,
  fetchMyBaskets,
  paymentMethodLabel,
  respondToBasket,
  type Basket,
} from "../api";
import { refreshBasketHint } from "../navigation";

const baskets = ref<Basket[]>([]);
const loading = ref(true);
const loadError = ref<string | null>(null);
/** Basket id currently being answered, to disable its buttons. */
const busyId = ref<number | null>(null);
const actionError = ref<string | null>(null);

/**
 * Refresh interval, same cadence as the notification bell.
 *
 * The page must stay live: the producer can adjust an offer or close the order
 * as collected while the visitor has this page open. Without polling, "marked
 * as collected" never appeared here — it only showed up after a full reload.
 */
const REFRESH_MS = 30_000;
let timer: number | undefined;

// No login required: the guest session cookie identifies the device (ADR-10),
// so an anonymous visitor sees the baskets they placed here.
async function loadBaskets(options: { silent?: boolean } = {}) {
  // A background refresh must not flash "Chargement…" over a rendered list, and
  // must not replace it with an error banner if one poll fails.
  if (!options.silent) {
    loading.value = true;
    loadError.value = null;
  }

  try {
    baskets.value = await fetchMyBaskets();
  } catch (error) {
    if (!options.silent) {
      loadError.value = error instanceof Error ? error.message : "Chargement impossible.";
    }
  } finally {
    if (!options.silent) loading.value = false;
  }
}

function startPolling() {
  if (timer !== undefined) return;
  timer = window.setInterval(() => {
    // Never swap the list under the visitor's cursor while they are answering
    // an offer: a status change mid-click would be confusing.
    if (busyId.value === null && document.visibilityState === "visible") {
      void loadBaskets({ silent: true });
    }
  }, REFRESH_MS);
}

/** Coming back to the tab is the most likely moment the state has changed. */
function onVisibilityChange() {
  if (document.visibilityState === "visible" && busyId.value === null) {
    void loadBaskets({ silent: true });
  }
}

onMounted(() => {
  void loadBaskets();
  startPolling();
  document.addEventListener("visibilitychange", onVisibilityChange);
});

onBeforeUnmount(() => {
  if (timer !== undefined) window.clearInterval(timer);
  timer = undefined;
  document.removeEventListener("visibilitychange", onVisibilityChange);
});

async function respond(basket: Basket, accept: boolean) {
  busyId.value = basket.id;
  actionError.value = null;

  try {
    const updated = await respondToBasket(basket.id, accept);
    // Replace in place so the list keeps its order and scroll position.
    baskets.value = baskets.value.map((b) => (b.id === updated.id ? updated : b));
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : "Action impossible.";
  } finally {
    busyId.value = null;
  }
}

/** Only the retained lines are billed; removed ones are shown struck through. */
function retainedTotal(basket: Basket): number {
  return basket.items
    .filter((item) => !item.removedByFarmer)
    .reduce((sum, item) => sum + item.lineTotal, 0);
}

/**
 * Status colours.
 *
 * `DELIVERED` is neutral rather than green: the order is over, it is history,
 * not something that still needs attention like a `CONFIRMED` one.
 */
const statusClasses: Record<string, string> = {
  PENDING_FARMER: "bg-honey-100 text-honey-500",
  OFFER_PROPOSED: "bg-brand-100 text-brand-800",
  CONFIRMED: "bg-brand-600 text-white",
  DELIVERED: "bg-surface-muted text-ink-muted",
  REJECTED: "bg-red-100 text-red-800",
};

function reload() {
  void loadBaskets();
  void refreshBasketHint();
}

/** True while at least one order is still being negotiated. */
function hasPending(): boolean {
  return baskets.value.some((b) => b.status === "PENDING_FARMER");
}
</script>

<template>
  <div class="mx-auto max-w-3xl px-4 pb-14 pt-6">
    <nav class="pb-3">
      <router-link to="/" class="text-sm text-brand-700 hover:underline">← Retour à la carte</router-link>
    </nav>

    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-ink">Mes paniers</h1>
        <p class="mt-1 text-sm text-ink-muted">
          Le producteur retire les articles indisponibles et vous transmet une offre finale à
          accepter ou refuser.
        </p>
      </div>
      <button
        v-if="!loading && !loadError"
        type="button"
        class="rounded-lg border border-line px-3 py-1.5 text-sm text-ink transition hover:bg-surface-muted"
        @click="reload"
      >
        Rafraîchir
      </button>
    </div>

    <div v-if="loading" class="mt-6 p-8 text-center text-ink-muted">Chargement…</div>

    <div
      v-else-if="loadError"
      class="mt-6 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800"
    >
      {{ loadError }}
    </div>

    <div
      v-else-if="baskets.length === 0"
      class="mt-6 rounded-xl border border-dashed border-line bg-surface-muted p-8 text-center"
    >
      <p class="text-2xl" aria-hidden="true">🧺</p>
      <p class="mt-2 font-semibold text-ink">Aucun panier sur cet appareil.</p>
      <router-link
        to="/"
        class="mt-3 inline-block rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700"
      >
        Explorer la carte
      </router-link>
    </div>

    <p
      v-if="actionError"
      class="mt-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800"
    >
      {{ actionError }}
    </p>

    <p v-if="hasPending()" class="mt-4 text-xs text-ink-muted">
      Cette page se met à jour automatiquement toutes les 30 secondes.
    </p>

    <ul class="mt-4 space-y-4">
      <li
        v-for="basket in baskets"
        :key="basket.id"
        class="rounded-2xl border border-line bg-surface-raised p-5 shadow-sm"
      >
        <header class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 class="font-semibold text-ink">{{ basket.farmName }}</h2>
            <p class="text-xs text-ink-muted">
              Référence <strong class="font-mono text-ink">{{ basket.reference }}</strong> ·
              {{ basket.createdAt }} ·
              {{ paymentMethodLabel(basket.paymentMethod) }}
            </p>
          </div>
          <span
            class="rounded-full px-3 py-1 text-xs font-semibold"
            :class="statusClasses[basket.status] ?? 'bg-surface-muted text-ink-muted'"
          >
            {{ basketStatusLabel(basket.status) }}
          </span>
        </header>

        <ul class="mt-3 divide-y divide-[color:var(--color-line)] text-sm">
          <li
            v-for="item in basket.items"
            :key="item.id"
            class="flex items-center justify-between gap-3 py-1.5"
            :class="item.removedByFarmer ? 'text-ink-muted line-through' : 'text-ink'"
          >
            <span>
              {{ item.name }}
              <span class="text-xs text-ink-muted">({{ item.unit }})</span>
              <span
                v-if="item.removedByFarmer"
                class="ml-2 text-xs font-semibold text-red-700"
                style="text-decoration: none"
              >
                indisponible
              </span>
            </span>
            <span class="whitespace-nowrap">
              {{ item.quantity }} × {{ item.unitPrice.toFixed(2) }} =
              {{ item.lineTotal.toFixed(2) }} CHF
            </span>
          </li>
        </ul>

        <p class="mt-3 border-t border-line pt-2 text-right font-semibold text-ink">
          Total : {{ retainedTotal(basket).toFixed(2) }} CHF
        </p>

        <!-- Accept / refuse only makes sense once the producer answered (`C1-F4`). -->
        <div v-if="basket.status === 'OFFER_PROPOSED'" class="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            class="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="busyId === basket.id"
            @click="respond(basket, true)"
          >
            Accepter l'offre
          </button>
          <button
            type="button"
            class="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="busyId === basket.id"
            @click="respond(basket, false)"
          >
            Refuser
          </button>
        </div>

        <p v-if="basket.status === 'CONFIRMED'" class="mt-3 rounded-lg bg-brand-50 p-3 text-sm text-brand-800">
          Panier confirmé : il vous attend à la ferme. Le règlement se fait sur place.
          <span v-if="basket.contactEmail" class="mt-1 block text-xs">
            Confirmation envoyée à {{ basket.contactEmail }}.
          </span>
        </p>
        <p v-else-if="basket.status === 'DELIVERED'" class="mt-3 text-sm text-ink-muted">
          Panier retiré à la ferme. Merci de votre visite !
        </p>
        <p v-else-if="basket.status === 'REJECTED'" class="mt-3 text-sm text-red-700">
          Cette demande n'a pas abouti.
        </p>
        <p v-else-if="basket.status === 'PENDING_FARMER'" class="mt-3 text-sm text-ink-muted">
          En attente de la vérification de disponibilité par le producteur.
          <button type="button" class="ml-1 text-brand-700 underline" @click="reload">Rafraîchir</button>
        </p>
      </li>
    </ul>
  </div>
</template>
