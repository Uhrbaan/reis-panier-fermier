<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";

import {
  fetchApprovedFarmsForAdmin,
  fetchPendingFarms,
  paymentMethodLabel,
  setFarmStatus,
  type Farm,
} from "../api";
import { authState, clearSession, currentRole } from "../auth";
import AuthModal from "../components/AuthModal.vue";
import FarmLocationMap from "../components/FarmLocationMap.vue";
import { refreshBasketHint } from "../navigation";

/**
 * Administrator area (`C3-F1`).
 *
 * Lists the storefronts waiting for validation and lets an admin approve or
 * reject each one, then shows what is already published. Rejecting keeps the
 * farm in the database; the producer sees the `REJECTED` badge and, on their
 * next save, it returns to `PENDING_APPROVAL` automatically (`C2-F4`).
 */

const farms = ref<Farm[]>([]);
const approved = ref<Farm[]>([]);
const loading = ref(false);
const errorMsg = ref<string | null>(null);
/** Id of the farm currently being approved/rejected, to disable its buttons. */
const busyId = ref<number | null>(null);
const notice = ref<string | null>(null);

const isAdmin = computed(() => currentRole.value === "ADMIN");
const isLoggedIn = computed(() => authState.token !== null);

/**
 * Farm whose position is currently drawn on the map.
 *
 * MapLibre allocates one WebGL context per `Map`, and browsers only allow a
 * handful, so a single map is mounted — inside a panel above the queue — and
 * moved by changing `focusedId`.
 */
const focusedId = ref<number | null>(null);
const focusedFarm = computed(
  () =>
    farms.value.find((f) => f.id === focusedId.value) ??
    approved.value.find((f) => f.id === focusedId.value) ??
    null
);

async function load() {
  if (!isAdmin.value) return;

  loading.value = true;
  errorMsg.value = null;
  try {
    // Both lists in parallel: the admin page is one screen, not two requests
    // stacked.
    const [pending, published] = await Promise.all([
      fetchPendingFarms(),
      fetchApprovedFarmsForAdmin(),
    ]);
    farms.value = pending;
    approved.value = published;

    // The map lives in its own panel: a farm that moved out of the queue must
    // not keep it open with stale coordinates.
    const visible =
      pending.some((f) => f.id === focusedId.value) ||
      published.some((f) => f.id === focusedId.value);
    if (!visible) focusedId.value = null;
  } catch (err) {
    errorMsg.value =
      err instanceof Error ? err.message : "Impossible de charger les fermes.";
  } finally {
    loading.value = false;
  }
}

async function decide(farm: Farm, status: "APPROVED" | "REJECTED") {
  busyId.value = farm.id;
  errorMsg.value = null;
  notice.value = null;

  try {
    await setFarmStatus(farm.id, status);
    notice.value =
      status === "APPROVED"
        ? `« ${farm.name} » est approuvée et désormais visible sur la carte.`
        : `« ${farm.name} » a été rejetée. Le producteur peut corriger et resoumettre.`;
    focusedId.value = null;
    await load();
    void refreshBasketHint();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Action impossible.";
  } finally {
    busyId.value = null;
  }
}

function logout() {
  clearSession();
  farms.value = [];
  approved.value = [];
  focusedId.value = null;
  notice.value = null;
  errorMsg.value = null;
  void refreshBasketHint();
}

/** Reload as soon as an admin session is opened in the modal. */
watch(isAdmin, (admin) => {
  if (admin) void load();
});

onMounted(load);
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-6 px-4 py-8 text-left">
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-ink">Administration</h1>
        <p class="text-sm text-ink-muted">Validez les vitrines avant leur publication.</p>
      </div>
      <button
        v-if="isLoggedIn"
        type="button"
        class="rounded-lg border border-line px-3 py-1.5 text-sm text-ink transition hover:bg-surface-muted"
        @click="logout"
      >
        Se déconnecter
      </button>
    </header>

    <!-- 1. Pas de session -->
    <div v-if="!isLoggedIn" class="mx-auto max-w-md">
      <AuthModal initial-mode="login" @authenticated="load" />
    </div>

    <!-- 2. Connecté mais pas admin -->
    <div
      v-else-if="!isAdmin"
      class="rounded-xl border border-honey-300 bg-honey-100 p-4 text-sm text-brand-900"
    >
      Ce compte n'a pas le rôle <strong>ADMIN</strong>. Utilise le compte administrateur de
      démonstration depuis le panneau « Comptes de démo » du formulaire de connexion.
    </div>

    <!-- 3. Admin -->
    <template v-else>
      <div
        v-if="errorMsg"
        role="alert"
        class="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800"
      >
        {{ errorMsg }}
      </div>
      <div
        v-if="notice"
        role="status"
        class="rounded-xl border border-brand-500 bg-brand-50 p-3 text-sm text-brand-800"
      >
        {{ notice }}
      </div>

      <!-- Position check panel (`C3-F1`): one map at a time, reused for the
           pending farm or the published one the admin is inspecting. -->
      <section
        v-if="focusedFarm"
        class="rounded-2xl border border-line bg-surface-raised p-4 shadow-sm"
        data-testid="farm-location-panel"
      >
        <div class="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <h2 class="text-base font-semibold text-ink">
            Position — {{ focusedFarm.name }}
          </h2>
          <button
            type="button"
            class="text-xs font-semibold text-brand-700 hover:underline"
            @click="focusedId = null"
          >
            Fermer
          </button>
        </div>
        <p class="mb-2 text-sm text-ink-muted">{{ focusedFarm.address }}</p>
        <FarmLocationMap
          :latitude="focusedFarm.latitude"
          :longitude="focusedFarm.longitude"
          :label="focusedFarm.name"
        />
        <p class="mt-2 text-xs text-ink-muted">
          Si le repère ne correspond pas à l'exploitation, rejette la vitrine : le producteur
          corrigera son adresse et la resoumettra (C2-F4).
        </p>
      </section>

      <!-- Farm awaiting validation -->
      <section>
        <div class="mb-2 flex items-center justify-between">
          <h2 class="text-sm font-semibold uppercase tracking-wide text-ink-muted">
            En attente de validation ({{ farms.length }})
          </h2>
          <button
            type="button"
            class="rounded-lg border border-line px-3 py-1.5 text-sm text-ink transition hover:bg-surface-muted"
            :disabled="loading"
            @click="load"
          >
            {{ loading ? "Chargement…" : "Rafraîchir" }}
          </button>
        </div>

        <p v-if="loading && farms.length === 0" class="py-8 text-center text-sm text-ink-muted">
          Chargement des fermes en attente…
        </p>

        <p
          v-else-if="farms.length === 0"
          class="rounded-xl border border-dashed border-line bg-surface-muted p-6 text-center text-sm text-ink-muted"
        >
          Aucune ferme en attente. Toutes les vitrines soumises ont été traitées.
        </p>

        <article
          v-for="farm in farms"
          :key="farm.id"
          class="mt-3 overflow-hidden rounded-2xl border border-line bg-surface-raised shadow-sm"
        >
          <img
            v-if="farm.bannerUrl"
            :src="farm.bannerUrl"
            :alt="`Bannière de ${farm.name}`"
            class="h-40 w-full object-cover"
          />
          <div v-else class="flex h-20 w-full items-center justify-center bg-brand-50 text-2xl">
            🌾
          </div>

          <div class="space-y-3 p-4">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <h3 class="text-lg font-bold text-ink">{{ farm.name }}</h3>
              <span class="rounded-full bg-honey-100 px-3 py-0.5 text-xs font-semibold text-honey-500">
                En attente
              </span>
            </div>

            <dl class="grid gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt class="text-xs uppercase tracking-wide text-ink-muted">Adresse</dt>
                <dd class="text-ink">{{ farm.address }}</dd>
              </div>
              <div>
                <dt class="text-xs uppercase tracking-wide text-ink-muted">Coordonnées</dt>
                <dd class="text-ink">{{ farm.latitude.toFixed(4) }}, {{ farm.longitude.toFixed(4) }}</dd>
              </div>
              <div>
                <dt class="text-xs uppercase tracking-wide text-ink-muted">Horaires</dt>
                <dd class="whitespace-pre-line text-ink">{{ farm.openingHours }}</dd>
              </div>
              <div>
                <dt class="text-xs uppercase tracking-wide text-ink-muted">Paiements</dt>
                <dd class="text-ink">{{ farm.paymentMethods.map(paymentMethodLabel).join(", ") || "—" }}</dd>
              </div>
            </dl>

            <div>
              <p class="text-xs uppercase tracking-wide text-ink-muted">Description</p>
              <div
                v-if="farm.descriptionHtml"
                class="description-html mt-1 rounded-lg border border-line bg-surface-muted p-3 text-sm text-ink"
                v-html="farm.descriptionHtml"
              />
              <p v-else class="mt-1 text-sm italic text-ink-muted">Aucune description.</p>
            </div>

            <div>
              <p class="text-xs uppercase tracking-wide text-ink-muted">
                Catalogue ({{ farm.products.length }})
              </p>
              <ul v-if="farm.products.length" class="mt-1 space-y-0.5 text-sm text-ink">
                <li v-for="product in farm.products" :key="product.id">
                  {{ product.name }} — {{ product.unitPrice.toFixed(2) }} CHF / {{ product.unit }}
                </li>
              </ul>
              <p v-else class="mt-1 text-sm italic text-ink-muted">Aucun produit.</p>
            </div>

            <div class="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                class="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50"
                :disabled="busyId === farm.id"
                @click="decide(farm, 'APPROVED')"
              >
                Approuver
              </button>
              <button
                type="button"
                class="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                :disabled="busyId === farm.id"
                @click="decide(farm, 'REJECTED')"
              >
                Rejeter
              </button>
              <button
                type="button"
                class="rounded-lg border border-line px-4 py-2 text-sm text-ink transition hover:bg-surface-muted"
                @click="focusedId = farm.id"
              >
                Voir sur la carte
              </button>
            </div>
          </div>
        </article>
      </section>

      <!-- Published farms (read-only overview) -->
      <section v-if="approved.length > 0" class="pt-2">
        <h2 class="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-muted">
          Fermes publiées ({{ approved.length }})
        </h2>
        <ul class="divide-y divide-[color:var(--color-line)] rounded-xl border border-line">
          <li
            v-for="farm in approved"
            :key="farm.id"
            class="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
          >
            <span class="text-ink">
              <strong>{{ farm.name }}</strong>
              <span class="text-ink-muted"> · {{ farm.address }}</span>
            </span>
            <span class="flex items-center gap-3">
              <span class="rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-semibold text-brand-800">
                Publiée
              </span>
              <button
                type="button"
                class="text-xs font-semibold text-brand-700 hover:underline"
                @click="focusedId = farm.id"
              >
                Position
              </button>
              <router-link :to="`/ferme/${farm.id}`" class="text-xs font-semibold text-brand-700 hover:underline">
                Voir la fiche
              </router-link>
            </span>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
