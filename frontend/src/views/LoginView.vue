<script setup lang="ts">
import { useRoute, useRouter } from "vue-router";

import AuthModal from "../components/AuthModal.vue";
import { refreshBasketHint } from "../navigation";

/**
 * Sign-in page for producers and administrators.
 *
 * Buying food does not require an account (ADR-10), so this page is not the
 * entry point of the shop: it exists for the two roles that manage something.
 * The wording says so explicitly, otherwise a visitor would reasonably expect a
 * customer account to be required before ordering.
 */

const router = useRouter();
const route = useRoute();

function onAuthenticated() {
  void refreshBasketHint();
  // `next` is set by the navbar when it redirected an anonymous visitor from a
  // protected page, so signing in resumes what they were doing.
  const next = typeof route.query.next === "string" ? route.query.next : "/";
  void router.push(next);
}
</script>

<template>
  <div class="mx-auto max-w-lg px-4 py-10">
    <div class="mb-6 text-center">
      <h1 class="text-2xl font-bold text-ink">Espace professionnel</h1>
      <p class="mt-2 text-sm leading-relaxed text-ink-muted">
        Cette connexion est réservée aux <strong>producteurs</strong> et aux
        <strong>administrateurs</strong>.
      </p>
      <p class="mt-1 text-sm leading-relaxed text-ink-muted">
        Pour commander, <strong>aucun compte n'est nécessaire</strong> : remplissez simplement
        votre panier sur la page d'une ferme.
      </p>
    </div>

    <AuthModal initial-mode="login" @authenticated="onAuthenticated" />
  </div>
</template>
