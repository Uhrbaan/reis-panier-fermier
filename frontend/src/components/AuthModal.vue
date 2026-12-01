<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { fetchDemoAccounts, login, register, type DemoAccount } from "../api";
import { setSession, type SessionUser } from "../auth";

/**
 * Login / registration modal (`T1.3`).
 *
 * Emits `authenticated` with the opened session so the parent view can react
 * (e.g. reload the producer's storefront). The token itself is stored by
 * `setSession`, never held in a component ref.
 */

const emit = defineEmits<{
  authenticated: [user: SessionUser];
}>();

const props = defineProps<{
  /** Which tab to open on mount. */
  initialMode?: "login" | "register";
  /** Restricts registration to a role (used by the producer area). */
  forcedRole?: "FARMER";
}>();

const mode = ref<"login" | "register">(props.initialMode ?? "login");

const form = reactive({
  name: "",
  email: "",
  password: "",
  // Producers are the only role that can register: buying needs no account at
  // all (ADR-10), and administrators are seeded, never self-registered.
  role: (props.forcedRole ?? "FARMER") as "FARMER",
});

const pending = ref(false);
const errorMsg = ref<string | null>(null);

/**
 * Seeded accounts for one-click sign-in (`GET /api/demo/accounts`).
 *
 * Empty outside development, because the endpoint does not exist there — the
 * panel below then renders nothing at all. The credentials are never hardcoded
 * in this file: doing so would ship them inside the public production bundle.
 */
const demoAccounts = ref<DemoAccount[]>([]);
const demoOpen = ref(true);
const demoPendingEmail = ref<string | null>(null);

onMounted(async () => {
  demoAccounts.value = await fetchDemoAccounts();
});

/** Fill the form and sign in immediately, so a demo is a single click. */
async function loginAs(account: DemoAccount) {
  errorMsg.value = null;
  demoPendingEmail.value = account.email;
  pending.value = true;

  try {
    const session = await login(account.email, account.password);
    setSession(session.token, session.user);
    form.password = "";
    emit("authenticated", session.user);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Authentification impossible.";
  } finally {
    pending.value = false;
    demoPendingEmail.value = null;
  }
}

const roleLabels: Record<DemoAccount["role"], string> = {
  ADMIN: "Admin",
  CLIENT: "Client",
  FARMER: "Producteur",
};

const isRegister = computed(() => mode.value === "register");

const title = computed(() =>
  isRegister.value ? "Créer un compte" : "Se connecter"
);

function switchMode(next: "login" | "register") {
  mode.value = next;
  errorMsg.value = null;
}

async function submit() {
  errorMsg.value = null;

  if (!form.email.trim()) {
    errorMsg.value = "Indique ton adresse e-mail.";
    return;
  }
  if (!form.password) {
    errorMsg.value = "Indique ton mot de passe.";
    return;
  }
  if (isRegister.value && !form.name.trim()) {
    errorMsg.value = "Indique ton nom.";
    return;
  }

  pending.value = true;
  try {
    const session = isRegister.value
      ? await register({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          role: form.role,
        })
      : await login(form.email.trim(), form.password);

    setSession(session.token, session.user);
    form.password = "";
    emit("authenticated", session.user);
  } catch (err) {
    errorMsg.value =
      err instanceof Error ? err.message : "Authentification impossible.";
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <section class="mx-auto max-w-md rounded-xl border border-line bg-surface p-6 text-left shadow-sm">
    <h2 class="mb-1 text-xl font-bold text-ink">{{ title }}</h2>
    <p class="mb-5 text-sm text-ink-muted">
      {{
        isRegister
          ? "Crée ton compte producteur pour présenter ta ferme et recevoir des demandes de panier."
          : "Connexion réservée aux producteurs et aux administrateurs."
      }}
    </p>

    <div class="mb-5 flex overflow-hidden rounded-lg border border-line text-sm">
      <button
        type="button"
        class="flex-1 px-3 py-1.5 transition"
        :class="mode === 'login' ? 'bg-brand-50 font-semibold text-brand-700' : 'text-ink-muted hover:bg-surface-muted'"
        @click="switchMode('login')"
      >
        Se connecter
      </button>
      <button
        type="button"
        class="flex-1 border-l border-line px-3 py-1.5 transition"
        :class="mode === 'register' ? 'bg-brand-50 font-semibold text-brand-700' : 'text-ink-muted hover:bg-surface-muted'"
        @click="switchMode('register')"
      >
        Créer un compte producteur
      </button>
    </div>

    <form class="space-y-4" @submit.prevent="submit" novalidate>
      <div
        v-if="errorMsg"
        role="alert"
        class="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
      >
        {{ errorMsg }}
      </div>

      <div v-if="isRegister">
        <label for="auth-name" class="mb-1 block text-sm font-medium text-ink">
          Nom <span class="text-red-600">*</span>
        </label>
        <input
          id="auth-name"
          v-model="form.name"
          type="text"
          autocomplete="name"
          placeholder="Ex. Marie Dupont"
          class="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-brand-600 focus:outline-none"
        />
      </div>

      <div>
        <label for="auth-email" class="mb-1 block text-sm font-medium text-ink">
          Adresse e-mail <span class="text-red-600">*</span>
        </label>
        <input
          id="auth-email"
          v-model="form.email"
          type="email"
          autocomplete="email"
          placeholder="prenom@example.ch"
          class="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-brand-600 focus:outline-none"
        />
      </div>

      <div>
        <label for="auth-password" class="mb-1 block text-sm font-medium text-ink">
          Mot de passe <span class="text-red-600">*</span>
        </label>
        <input
          id="auth-password"
          v-model="form.password"
          type="password"
          :autocomplete="isRegister ? 'new-password' : 'current-password'"
          :placeholder="isRegister ? 'Au moins 8 caractères' : '••••••••'"
          class="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-brand-600 focus:outline-none"
        />
        <p v-if="isRegister" class="mt-1 text-xs text-ink-muted">
          Au moins 8 caractères.
        </p>
      </div>

      <p v-if="isRegister" class="rounded-lg bg-surface-muted p-3 text-xs text-ink-muted">
        Le compte créé est un compte <strong>producteur</strong>. Aucune adresse personnelle ni
        position GPS n'est demandée (confidentialité, <code>C1-NF1</code>).
      </p>

      <button
        type="submit"
        :disabled="pending"
        class="w-full rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50"
      >
        {{ pending ? "Veuillez patienter…" : isRegister ? "Créer mon compte producteur" : "Se connecter" }}
      </button>
    </form>

    <p class="mt-4 rounded-lg border border-honey-300 bg-honey-100 p-3 text-xs leading-relaxed text-brand-900">
      Pas besoin de compte pour commander : composez votre panier sur la page d'une ferme, il est
      rattaché à cet appareil.
    </p>

    <!-- Comptes de démonstration : présents uniquement hors production. -->
    <section v-if="demoAccounts.length > 0" class="mt-6 border-t border-dashed border-line pt-4">
      <button
        type="button"
        class="flex w-full items-center justify-between text-left text-xs font-semibold uppercase tracking-wide text-ink-muted hover:text-ink"
        @click="demoOpen = !demoOpen"
      >
        <span>Comptes de démo (dev)</span>
        <span>{{ demoOpen ? "−" : "+" }}</span>
      </button>

      <ul v-if="demoOpen" class="mt-2 space-y-2">
        <li v-for="account in demoAccounts" :key="account.email">
          <button
            type="button"
            class="flex w-full flex-col rounded-lg border border-line px-3 py-2 text-left text-sm transition hover:border-brand-500 hover:bg-brand-50 disabled:opacity-50"
            :disabled="pending"
            @click="loginAs(account)"
          >
            <span class="font-semibold text-ink">
              {{ roleLabels[account.role] }} — {{ account.name }}
              <span v-if="demoPendingEmail === account.email" class="text-xs font-normal">…</span>
            </span>
            <span class="text-xs text-ink-muted">{{ account.hint }}</span>
            <span class="text-xs text-ink-muted/70">{{ account.email }}</span>
          </button>
        </li>
      </ul>

      <p v-if="demoOpen" class="mt-2 text-xs text-ink-muted">
        Bouton disponible seulement en développement : ces comptes n'existent pas en production.
      </p>
    </section>
  </section>
</template>
