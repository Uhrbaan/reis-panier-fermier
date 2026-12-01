<script setup lang="ts">
// "Commandes reçues" — the producer side of the negotiation (`C2-F5`, `T3.4`).
//
// The producer never sets a price: they tick the items they cannot provide and
// the server recomputes the total from the price snapshot (`C3-F3`). The live
// preview below mirrors that arithmetic so the amount shown before saving is the
// amount the client will see.
//
// The list is split rather than flat: what still needs an action, then what is
// confirmed and only waiting to be handed over. Without that split a confirmed
// order stayed mixed with new requests forever, and the list never emptied.

import { computed, onMounted, ref } from "vue";

import {
  adjustBasket,
  basketStatusLabel,
  deliverBasket,
  fetchReceivedBaskets,
  paymentMethodLabel,
  type Basket,
} from "../api";
import { currentRole, isAuthenticated } from "../auth";

const baskets = ref<Basket[]>([]);
const loading = ref(true);
const loadError = ref<string | null>(null);
const actionError = ref<string | null>(null);
const busyId = ref<number | null>(null);

/** Item ids ticked for removal, per basket. Unticking restores the item. */
const removals = ref<Record<number, Set<number>>>({});

const canUseView = computed(() => isAuthenticated.value && currentRole.value === "FARMER");

/** New requests and proposed offers: the producer owes an action here. */
const openBaskets = computed(() =>
  baskets.value.filter((b) => b.status === "PENDING_FARMER" || b.status === "OFFER_PROPOSED")
);

/** Confirmed and waiting for collection. */
const toPrepare = computed(() => baskets.value.filter((b) => b.status === "CONFIRMED"));

/** Closed orders and refused requests. */
const closed = computed(() => baskets.value.filter((b) => b.status === "DELIVERED" || b.status === "REJECTED"));

async function loadBaskets() {
  loading.value = true;
  loadError.value = null;

  try {
    baskets.value = await fetchReceivedBaskets();
    // Every request starts with nothing ticked.
    removals.value = Object.fromEntries(baskets.value.map((b) => [b.id, new Set<number>()]));
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : "Chargement impossible.";
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  if (canUseView.value) void loadBaskets();
});

function removalSet(basketId: number): Set<number> {
  return removals.value[basketId] ?? new Set<number>();
}

function toggle(basketId: number, itemId: number) {
  const set = new Set(removalSet(basketId));
  if (set.has(itemId)) {
    set.delete(itemId);
  } else {
    set.add(itemId);
  }
  removals.value = { ...removals.value, [basketId]: set };
}

/** Live total of the lines that would survive this adjustment. */
function previewTotal(basket: Basket): number {
  const removed = removalSet(basket.id);
  return basket.items
    .filter((item) => !item.removedByFarmer && !removed.has(item.id))
    .reduce((sum, item) => sum + item.lineTotal, 0);
}

function willRejectEverything(basket: Basket): boolean {
  const removed = removalSet(basket.id);
  return basket.items.every((item) => item.removedByFarmer || removed.has(item.id));
}

async function submitAdjustment(basket: Basket) {
  busyId.value = basket.id;
  actionError.value = null;

  try {
    const updated = await adjustBasket(basket.id, [...removalSet(basket.id)]);
    baskets.value = baskets.value.map((b) => (b.id === updated.id ? updated : b));
    removals.value = { ...removals.value, [basket.id]: new Set<number>() };
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : "Action impossible.";
  } finally {
    busyId.value = null;
  }
}

/**
 * Close a confirmed order once the client has collected it (`C2-F5`).
 *
 * This is the only way out of `CONFIRMED`: previously a confirmed order stayed
 * there indefinitely, so "to prepare" and "done" were indistinguishable.
 */
async function markDelivered(basket: Basket) {
  busyId.value = basket.id;
  actionError.value = null;

  try {
    const updated = await deliverBasket(basket.id);
    baskets.value = baskets.value.map((b) => (b.id === updated.id ? updated : b));
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : "Action impossible.";
  } finally {
    busyId.value = null;
  }
}

const statusClasses: Record<string, string> = {
  PENDING_FARMER: "bg-honey-100 text-honey-500",
  OFFER_PROPOSED: "bg-brand-100 text-brand-800",
  CONFIRMED: "bg-brand-600 text-white",
  DELIVERED: "bg-surface-muted text-ink-muted",
  REJECTED: "bg-red-100 text-red-800",
};

/** Only baskets awaiting this producer can be edited. */
function isActionable(basket: Basket): boolean {
  return basket.status === "PENDING_FARMER";
}
</script>

<template>
  <div class="mx-auto max-w-3xl px-4 pb-14 pt-6">
    <div class="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-ink">Commandes reçues</h1>
        <p class="mt-1 text-sm text-ink-muted">
          Retirez les articles indisponibles : le total est recalculé automatiquement et transmis au
          client, qui accepte ou refuse l'offre.
        </p>
      </div>
      <button
        v-if="canUseView"
        type="button"
        class="rounded-lg border border-line px-3 py-1.5 text-sm text-ink transition hover:bg-surface-muted"
        :disabled="loading"
        @click="loadBaskets"
      >
        {{ loading ? "Chargement…" : "Rafraîchir" }}
      </button>
    </div>

    <div
      v-if="!canUseView"
      class="rounded-xl border border-honey-300 bg-honey-100 p-4 text-sm text-brand-900"
    >
      <p v-if="!isAuthenticated">
        <router-link :to="{ path: '/connexion', query: { next: '/producteur/commandes' } }" class="font-semibold underline">
          Connectez-vous
        </router-link>
        avec un compte producteur pour consulter vos commandes.
      </p>
      <p v-else>
        Cette page est réservée aux comptes producteurs. Vous êtes connecté en tant que
        <strong>{{ currentRole }}</strong>.
      </p>
    </div>

    <div v-else-if="loading" class="p-8 text-center text-ink-muted">Chargement…</div>

    <div
      v-else-if="loadError"
      class="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800"
    >
      {{ loadError }}
    </div>

    <template v-else>
      <p
        v-if="actionError"
        class="mb-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800"
      >
        {{ actionError }}
      </p>

      <p
        v-if="baskets.length === 0"
        class="rounded-xl border border-dashed border-line bg-surface-muted p-8 text-center text-ink-muted"
      >
        Aucune commande reçue pour le moment. Les demandes de panier apparaîtront ici dès qu'un
        client en enverra une.
      </p>

      <!-- 1. Requests and offers still needing an action -->
      <section v-if="openBaskets.length > 0">
        <h2 class="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-muted">
          À traiter ({{ openBaskets.length }})
        </h2>
        <ul class="space-y-4">
          <li
            v-for="basket in openBaskets"
            :key="basket.id"
            class="rounded-2xl border border-line bg-surface-raised p-5 shadow-sm"
          >
            <header class="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 class="font-semibold text-ink">
                  {{ basket.clientName }}
                  <span
                    v-if="basket.isGuest"
                    class="ml-2 rounded-full bg-surface-muted px-2 py-0.5 text-xs font-normal text-ink-muted"
                    title="Commande passée sans compte : le client suit son panier depuis son appareil."
                  >
                    invité
                  </span>
                </h3>
                <p class="text-xs text-ink-muted">
                  Référence <strong class="font-mono text-ink">{{ basket.reference }}</strong> ·
                  {{ basket.createdAt }} ·
                  {{ paymentMethodLabel(basket.paymentMethod) }}
                </p>
              </div>
              <span
                class="rounded-full px-3 py-1 text-xs font-semibold"
                :class="statusClasses[basket.status]"
              >
                {{ basketStatusLabel(basket.status) }}
              </span>
            </header>

            <ul class="mt-3 divide-y divide-[color:var(--color-line)] text-sm">
              <li
                v-for="item in basket.items"
                :key="item.id"
                class="flex items-center justify-between gap-3 py-2"
              >
                <label
                  class="flex flex-1 items-center gap-2"
                  :class="
                    item.removedByFarmer || removalSet(basket.id).has(item.id)
                      ? 'text-ink-muted line-through'
                      : 'text-ink'
                  "
                >
                  <input
                    v-if="isActionable(basket) && !item.removedByFarmer"
                    type="checkbox"
                    class="h-4 w-4 accent-brand-600"
                    :checked="removalSet(basket.id).has(item.id)"
                    @change="toggle(basket.id, item.id)"
                  />
                  <span>
                    {{ item.name }}
                    <span class="text-xs text-ink-muted">({{ item.unit }})</span>
                  </span>
                </label>
                <span
                  class="whitespace-nowrap text-ink"
                  :class="item.removedByFarmer ? 'text-ink-muted line-through' : ''"
                >
                  {{ item.quantity }} × {{ item.unitPrice.toFixed(2) }} =
                  {{ item.lineTotal.toFixed(2) }} CHF
                </span>
              </li>
            </ul>

            <div
              v-if="isActionable(basket)"
              class="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3"
            >
              <p class="text-sm">
                <span class="text-ink-muted">Nouveau total :</span>
                <strong class="text-ink">{{ previewTotal(basket).toFixed(2) }} CHF</strong>
                <span v-if="removalSet(basket.id).size > 0" class="ml-2 text-xs text-red-700">
                  {{ removalSet(basket.id).size }} article(s) retiré(s)
                </span>
              </p>
              <button
                type="button"
                class="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-40"
                :disabled="busyId === basket.id"
                @click="submitAdjustment(basket)"
              >
                {{ willRejectEverything(basket) ? "Refuser la demande" : "Valider l'offre" }}
              </button>
            </div>

            <p v-if="willRejectEverything(basket) && isActionable(basket)" class="mt-2 text-xs text-red-700">
              Tous les articles sont retirés : la demande sera refusée et le client notifié.
            </p>

            <p
              v-if="!isActionable(basket)"
              class="mt-3 border-t border-line pt-2 text-sm text-brand-800"
            >
              Offre transmise au client, en attente de sa décision.
            </p>
          </li>
        </ul>
      </section>

      <!-- 2. Confirmed: to hand over -->
      <section v-if="toPrepare.length > 0" class="mt-8">
        <h2 class="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-muted">
          À préparer ({{ toPrepare.length }})
        </h2>
        <ul class="space-y-4">
          <li
            v-for="basket in toPrepare"
            :key="basket.id"
            class="rounded-2xl border border-brand-500 bg-brand-50 p-5"
          >
            <header class="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 class="font-semibold text-brand-900">{{ basket.clientName }}</h3>
                <p class="text-xs text-brand-800">
                  Référence <strong class="font-mono">{{ basket.reference }}</strong> ·
                  {{ paymentMethodLabel(basket.paymentMethod) }} ·
                  {{ basket.totalAmount.toFixed(2) }} CHF
                </p>
              </div>
              <span class="rounded-full bg-brand-600 px-3 py-1 text-xs font-semibold text-white">
                {{ basketStatusLabel(basket.status) }}
              </span>
            </header>

            <ul class="mt-2 text-sm text-brand-900">
              <li v-for="item in basket.items.filter((i) => !i.removedByFarmer)" :key="item.id">
                {{ item.quantity }} × {{ item.name }}
              </li>
            </ul>

            <button
              type="button"
              class="mt-3 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-40"
              :disabled="busyId === basket.id"
              @click="markDelivered(basket)"
            >
              Marquer comme retirée
            </button>
          </li>
        </ul>
      </section>

      <!-- 3. History -->
      <section v-if="closed.length > 0" class="mt-8">
        <h2 class="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-muted">
          Historique ({{ closed.length }})
        </h2>
        <ul class="divide-y divide-[color:var(--color-line)] rounded-xl border border-line text-sm">
          <li
            v-for="basket in closed"
            :key="basket.id"
            class="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
          >
            <span class="text-ink">
              <strong class="font-mono">{{ basket.reference }}</strong> · {{ basket.clientName }}
            </span>
            <span class="flex items-center gap-3">
              <span class="text-ink-muted">{{ basket.totalAmount.toFixed(2) }} CHF</span>
              <span
                class="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                :class="statusClasses[basket.status]"
              >
                {{ basketStatusLabel(basket.status) }}
              </span>
            </span>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
