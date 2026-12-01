<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import {
  createBasket,
  fetchFarmById,
  paymentMethodLabel,
  type Farm,
  type PaymentMethod,
} from "../api";
import { refreshBasketHint } from "../navigation";

/**
 * Public storefront (`C1-F2`) and basket composition (`C1-F3`).
 *
 * The basket is built per farm and kept on this device until it is sent: adding
 * an item is a local action, so a visitor can change their mind, reload the page
 * without losing the selection, and only commit once. One farm = one basket,
 * which is the rule the server enforces anyway (all lines belong to one farm).
 *
 * Sending the request needs no account (ADR-10). The contact e-mail is optional
 * and only used for the single confirmation message.
 */

const route = useRoute();
const router = useRouter();

const farm = ref<Farm | null>(null);
const loading = ref(true);
const loadError = ref<string | null>(null);
const quantities = ref<Record<number, number>>({});
const selectedPayment = ref<PaymentMethod | "">("");
const contactEmail = ref("");
const orderSubmitted = ref(false);
const submitting = ref(false);
const submitError = ref<string | null>(null);

const MAX_QTY = 50;

/** Local draft key, one per farm, so a reload does not lose the selection. */
function draftKey(farmId: number): string {
  return `panierfermier.draft.${farmId}`;
}

function saveDraft() {
  if (!farm.value) return;
  try {
    localStorage.setItem(draftKey(farm.value.id), JSON.stringify(quantities.value));
  } catch {
    // Private browsing can refuse storage; the basket then simply is not kept.
  }
}

function readDraft(farmId: number): Record<number, number> {
  try {
    const raw = localStorage.getItem(draftKey(farmId));
    return raw ? (JSON.parse(raw) as Record<number, number>) : {};
  } catch {
    return {};
  }
}

async function loadFarm() {
  const id = Number(route.params.id);
  loading.value = true;
  loadError.value = null;
  farm.value = null;
  orderSubmitted.value = false;
  submitError.value = null;
  contactEmail.value = "";

  try {
    const found = await fetchFarmById(id);
    farm.value = found;

    // Restore any draft for this farm, but only for products that still exist
    // and are still priced the same way; a stale draft must not resurrect a
    // deleted product.
    const draft = readDraft(id);
    quantities.value = Object.fromEntries(
      found.products.map((p) => [p.id, Math.min(MAX_QTY, Math.max(0, Number(draft[p.id]) || 0))])
    );
    selectedPayment.value = found.paymentMethods[0] ?? "";
  } catch {
    loadError.value = "Ferme introuvable ou non approuvée.";
  } finally {
    loading.value = false;
  }
}

onMounted(loadFarm);
watch(() => route.params.id, loadFarm);

function setQty(productId: number, value: number) {
  const clean = Number.isFinite(value) ? Math.floor(value) : 0;
  quantities.value[productId] = Math.min(MAX_QTY, Math.max(0, clean));
  saveDraft();
}

function addToBasket(productId: number) {
  setQty(productId, (quantities.value[productId] ?? 0) + 1);
}

// Products have no stock/availability flag (`C2-F3`): the producer adjusts the
// basket afterwards (`C2-F5`), so every catalog item is requestable.
const basketLines = computed(() => {
  if (!farm.value) return [];
  return farm.value.products
    .filter((p) => (quantities.value[p.id] || 0) > 0)
    .map((p) => ({
      product: p,
      quantity: quantities.value[p.id] ?? 0,
      lineTotal: p.unitPrice * (quantities.value[p.id] ?? 0),
    }));
});

const subtotal = computed(() =>
  basketLines.value.reduce((sum, line) => sum + line.lineTotal, 0)
);

const articleCount = computed(() =>
  basketLines.value.reduce((sum, line) => sum + line.quantity, 0)
);

/**
 * Reference of the basket just placed.
 *
 * No link or token is handed out: the guest session cookie keeps the device
 * attached to the order (ADR-10), so the reference is the number to quote if
 * something goes wrong.
 */
const placed = ref<{ reference: string; emailed: boolean } | null>(null);

async function submitOrder() {
  if (!farm.value || basketLines.value.length === 0 || !selectedPayment.value) return;

  submitError.value = null;
  submitting.value = true;

  try {
    const result = await createBasket(
      farm.value.id,
      selectedPayment.value,
      basketLines.value.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
      contactEmail.value.trim() || null
    );
    placed.value = {
      reference: result.reference,
      emailed: Boolean(result.basket?.contactEmail),
    };
    orderSubmitted.value = true;

    // The draft is now an order: clear it so the same basket is not resent by
    // reflex on the next visit.
    localStorage.removeItem(draftKey(farm.value.id));
    quantities.value = Object.fromEntries(farm.value.products.map((p) => [p.id, 0]));
    await refreshBasketHint();
  } catch (error) {
    submitError.value =
      error instanceof Error ? error.message : "La demande n'a pas pu être envoyée.";
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div v-if="loading" class="p-8 text-center text-ink-muted">Chargement de la ferme…</div>

  <div v-else-if="farm" class="mx-auto max-w-4xl px-4 pb-12">
    <nav class="py-3">
      <router-link to="/" class="text-sm text-brand-700 hover:underline">
        ← Retour à la carte
      </router-link>
    </nav>

    <div class="overflow-hidden rounded-2xl border border-line bg-surface-raised shadow-sm">
      <!-- 1. Bannière photo (nullable tant que le producteur n'a rien téléversé) -->
      <img v-if="farm.bannerUrl" :src="farm.bannerUrl" :alt="farm.name" class="h-64 w-full object-cover" />
      <div v-else class="flex h-40 w-full items-center justify-center bg-brand-50 text-6xl">🌾</div>

      <div class="space-y-8 p-6">
        <header>
          <h1 class="text-3xl font-bold tracking-tight text-ink">{{ farm.name }}</h1>
          <p class="mt-1 text-sm text-ink-muted">
            {{ farm.paymentMethods.map(paymentMethodLabel).join(" · ") }}
          </p>
        </header>

        <!-- 2. Description (rendu HTML assaini par le serveur, ADR-04) -->
        <div v-if="farm.descriptionHtml" class="description-html text-ink" v-html="farm.descriptionHtml" />
        <p v-else class="leading-relaxed text-ink">{{ farm.description }}</p>

        <!-- 3. Infos pratiques -->
        <section class="grid gap-6 sm:grid-cols-2">
          <div>
            <h2 class="mb-1 text-sm font-semibold uppercase tracking-wide text-ink-muted">Adresse</h2>
            <address class="whitespace-pre-line not-italic text-ink">{{ farm.address }}</address>
          </div>
          <div>
            <h2 class="mb-1 text-sm font-semibold uppercase tracking-wide text-ink-muted">
              Horaires d'ouverture
            </h2>
            <p class="whitespace-pre-line text-ink">{{ farm.openingHours }}</p>
          </div>
        </section>

        <!-- 4. Catalogue avec ajout au panier -->
        <section>
          <h2 class="mb-3 text-lg font-semibold text-ink">Produits disponibles</h2>
          <ul class="divide-y divide-[color:var(--color-line)] rounded-xl border border-line">
            <li
              v-for="product in farm.products"
              :key="product.id"
              class="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
            >
              <div>
                <p class="font-medium text-ink">{{ product.name }}</p>
                <p class="text-sm text-ink-muted">
                  {{ product.unitPrice.toFixed(2) }} CHF / {{ product.unit }}
                </p>
              </div>

              <div class="flex items-center gap-2">
                <template v-if="(quantities[product.id] ?? 0) > 0">
                  <div class="flex items-center gap-1.5">
                    <button
                      type="button"
                      class="h-8 w-8 rounded-lg border border-line text-ink transition hover:bg-surface-muted disabled:opacity-40"
                      :aria-label="`Retirer un ${product.name}`"
                      @click="setQty(product.id, (quantities[product.id] ?? 0) - 1)"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      class="w-14 rounded-lg border border-line bg-surface py-1 text-center text-ink"
                      :value="quantities[product.id] ?? 0"
                      min="0"
                      :max="MAX_QTY"
                      :aria-label="`Quantité de ${product.name}`"
                      @input="setQty(product.id, Number(($event.target as HTMLInputElement).value))"
                    />
                    <button
                      type="button"
                      class="h-8 w-8 rounded-lg border border-line text-ink transition hover:bg-surface-muted disabled:opacity-40"
                      :aria-label="`Ajouter un ${product.name}`"
                      :disabled="(quantities[product.id] ?? 0) >= MAX_QTY"
                      @click="setQty(product.id, (quantities[product.id] ?? 0) + 1)"
                    >
                      +
                    </button>
                  </div>
                </template>
                <button
                  v-else
                  type="button"
                  class="rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-brand-700"
                  @click="addToBasket(product.id)"
                >
                  Ajouter au panier
                </button>
              </div>
            </li>
          </ul>
          <p v-if="farm.products.length === 0" class="text-sm italic text-ink-muted">
            Ce producteur n'a pas encore publié de produit.
          </p>
        </section>

        <!-- 5. Panier pour cette ferme -->
        <section v-if="orderSubmitted" class="rounded-xl border border-brand-500 bg-brand-50 p-5 text-ink">
          <p class="text-lg font-semibold text-brand-800">Demande envoyée !</p>
          <p class="mt-1 text-sm text-brand-800">
            Le producteur va vérifier la disponibilité de vos articles et vous transmettre son
            offre finale.
          </p>

          <p v-if="placed" class="mt-3">
            Votre référence de panier :
            <strong class="rounded bg-surface px-2 py-0.5 font-mono text-base text-ink">
              {{ placed.reference }}
            </strong>
          </p>
          <p v-if="placed" class="mt-1 text-xs text-brand-800">
            Notez-la : c'est le numéro à indiquer à l'administrateur en cas de problème.
          </p>
          <p v-if="placed?.emailed" class="mt-2 text-xs text-brand-800">
            Une confirmation vous sera envoyée par e-mail dès que vous aurez accepté l'offre.
          </p>
          <p class="mt-3 text-xs text-brand-800">
            Votre panier est rattaché à cet appareil : retrouvez-le dans « Mes paniers » sans créer
            de compte.
          </p>

          <button
            type="button"
            class="mt-4 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700"
            @click="router.push('/mes-paniers')"
          >
            Voir mes paniers
          </button>
        </section>

        <form v-else class="space-y-5" @submit.prevent="submitOrder">
          <section>
            <h2 class="mb-2 text-lg font-semibold text-ink">Paiement</h2>
            <div class="space-y-1.5">
              <label
                v-for="method in farm.paymentMethods"
                :key="method"
                class="flex cursor-pointer items-center gap-2 text-sm text-ink"
              >
                <input type="radio" :value="method" v-model="selectedPayment" />
                <span>{{ paymentMethodLabel(method) }}</span>
              </label>
            </div>
            <p class="mt-2 text-xs text-ink-muted">
              Règlement direct au producteur lors du retrait à la ferme, sans frais de plateforme.
            </p>
          </section>

          <section>
            <label for="basket-email" class="mb-1 block text-sm font-medium text-ink">
              E-mail de confirmation <span class="font-normal text-ink-muted">(facultatif)</span>
            </label>
            <input
              id="basket-email"
              v-model="contactEmail"
              type="email"
              autocomplete="email"
              placeholder="prenom@example.ch"
              class="w-full max-w-md rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-brand-600 focus:outline-none"
            />
            <p class="mt-1 text-xs text-ink-muted">
              Utilisé uniquement pour vous envoyer la référence de cette commande une fois acceptée.
              Aucune inscription, aucune autre utilisation.
            </p>
          </section>

          <!-- Récapitulatif du panier de cette ferme -->
          <div class="rounded-xl border border-line bg-surface-muted p-4">
            <h2 class="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-muted">
              Mon panier
            </h2>
            <p v-if="basketLines.length === 0" class="text-sm text-ink-muted">
              Ajoutez un produit ci-dessus pour commencer.
            </p>
            <ul v-else class="divide-y divide-[color:var(--color-line)] text-sm">
              <li
                v-for="line in basketLines"
                :key="line.product.id"
                class="flex items-center justify-between gap-3 py-1.5"
              >
                <span class="text-ink">
                  {{ line.quantity }} × {{ line.product.name }}
                  <span class="text-xs text-ink-muted">({{ line.product.unit }})</span>
                </span>
                <span class="whitespace-nowrap text-ink">{{ line.lineTotal.toFixed(2) }} CHF</span>
              </li>
            </ul>

            <div class="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
              <p class="text-sm text-ink-muted">
                {{ articleCount }} article(s) — ajustable par le producteur avant confirmation
              </p>
              <p class="text-lg font-bold text-ink">Total : {{ subtotal.toFixed(2) }} CHF</p>
            </div>

            <button
              type="submit"
              class="mt-3 w-full rounded-lg bg-brand-600 px-5 py-2.5 font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
              :disabled="basketLines.length === 0 || !selectedPayment || submitting"
            >
              {{ submitting ? "Envoi…" : "Envoyer la demande" }}
            </button>
          </div>
        </form>

        <p v-if="submitError" class="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {{ submitError }}
        </p>
      </div>
    </div>
  </div>

  <div v-else class="p-8 text-center text-ink-muted">
    {{ loadError ?? "Ferme introuvable." }}
    <router-link to="/" class="ml-2 text-brand-700 underline">Retour à la carte</router-link>
  </div>
</template>
