// Navigation state (layout).
//
// The navbar needs two facts that are not obvious from the JWT alone:
//   - which role is signed in, to show the right space;
//   - whether this device has at least one basket, because a visitor without an
//     account is legitimately tracking an order (ADR-10) and must be offered a
//     way back to it.
//
// Rather than each view asking the API on mount, this store holds the state and
// exposes a `refresh` the views call after any mutation that can change it.

import { computed, ref } from "vue";

import { fetchMyBaskets } from "./api";
import { currentRole, isAuthenticated } from "./auth";

/** True when the current device or account has at least one basket. */
export const hasBaskets = ref(false);

/**
 * Re-read whether this device or account holds at least one basket.
 *
 * Used by the navbar to decide whether "Mes paniers" is useful. The list itself
 * is a single call, so this doubles as the refresh after an order was placed;
 * the navigation store deliberately keeps only the boolean.
 */
export async function refreshBasketHint(): Promise<void> {
  try {
    hasBaskets.value = (await fetchMyBaskets()).length > 0;
  } catch {
    hasBaskets.value = false;
  }
}

export const isFarmer = computed(() => currentRole.value === "FARMER");
export const isAdmin = computed(() => currentRole.value === "ADMIN");

/**
 * "Mes paniers" is useful to a buyer: an account with a basket, or a device
 * that placed one without signing up.
 *
 * Hiding it from anonymous visitors would strand exactly the people ADR-10 was
 * designed for. It is also hidden from producers and administrators who have no
 * basket of their own: their space is the order list, and a link to an empty
 * list only adds noise to the navigation.
 */
export const showMyBaskets = computed(() => {
  if (isAuthenticated.value && !isFarmer.value && !isAdmin.value) return true;
  return hasBaskets.value;
});

/** Reset the hint when the session changes, so it is re-read for the new user. */
export function resetBasketHint(): void {
  hasBaskets.value = false;
}
