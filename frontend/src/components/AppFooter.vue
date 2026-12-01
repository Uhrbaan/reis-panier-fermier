<script setup lang="ts">
import { isAdmin, isFarmer, showMyBaskets } from "../navigation";
import { isAuthenticated } from "../auth";
</script>

<template>
  <footer class="mt-auto border-t border-line bg-surface-muted">
    <div class="mx-auto grid max-w-6xl gap-6 px-6 py-7 text-sm sm:grid-cols-2 lg:grid-cols-4">
      <!-- Brand and promise -->
      <div>
        <p class="flex items-center gap-2 text-base font-bold text-ink">
          <span
            class="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-600 text-white"
            aria-hidden="true"
          >
            🌾
          </span>
          Panier<span class="text-brand-600">Fermier</span>
        </p>
        <p class="mt-1.5 leading-relaxed text-ink-muted">
          Les paniers des fermes autour de chez vous, réservés en ligne et retirés sur place.
        </p>
      </div>

      <!-- How it works -->
      <div>
        <p class="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
          Comment ça marche
        </p>
        <ol class="space-y-1.5 text-ink-muted">
          <li>1. Explorez la carte, sans position GPS.</li>
          <li>2. Composez votre panier et choisissez le paiement.</li>
          <li>3. Le producteur ajuste, vous confirmez, vous retirez.</li>
        </ol>
      </div>

      <!-- Navigation -->
      <div>
        <p class="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">Accès</p>
        <ul class="space-y-1.5">
          <li><router-link to="/" class="text-ink-muted hover:text-brand-700 hover:underline">Carte des fermes</router-link></li>
          <li v-if="showMyBaskets"><router-link to="/mes-paniers" class="text-ink-muted hover:text-brand-700 hover:underline">Mes paniers</router-link></li>
          <li v-if="isFarmer"><router-link to="/producteur" class="text-ink-muted hover:text-brand-700 hover:underline">Espace producteur</router-link></li>
          <li v-if="isAdmin"><router-link to="/admin" class="text-ink-muted hover:text-brand-700 hover:underline">Administration</router-link></li>
          <li v-if="!isAuthenticated"><router-link to="/connexion" class="text-ink-muted hover:text-brand-700 hover:underline">Connexion</router-link></li>
        </ul>
      </div>

      <!-- Privacy and credits -->
      <div>
        <p class="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">Confidentialité</p>
        <p class="leading-relaxed text-ink-muted">
          Aucune position GPS, aucune adresse personnelle. Paiement à la ferme, sans commission
          de plateforme.
        </p>
      </div>
    </div>

    <div class="border-t border-line">
      <div
        class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-6 py-3 text-xs text-ink-muted"
      >
        <p>
          Projet universitaire — Requirements Engineering for Information Systems, Université de
          Fribourg (2026).
        </p>
        <p>
          Cartographie
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
            class="hover:text-brand-700 hover:underline"
          >
            OpenStreetMap</a
          >
          ·
          <a
            href="https://maplibre.org/"
            target="_blank"
            rel="noopener noreferrer"
            class="hover:text-brand-700 hover:underline"
          >
            MapLibre</a
          >
        </p>
      </div>
    </div>
  </footer>
</template>
