// Theme preference (`C3-NF1`, ergonomics).
//
// Three states, in this order of precedence:
//   1. the visitor clicked the sun/moon: their choice is remembered;
//   2. otherwise the operating system preference;
//   3. otherwise light.
//
// The class lives on `<html>` so the Tailwind `dark` variant and the CSS
// variables in `style.css` both react to it, and so it applies to everything
// rendered by this page, popups included.

import { computed, ref } from "vue";

export type Theme = "light" | "dark";

const STORAGE_KEY = "panierfermier.theme";

function systemPrefersDark(): boolean {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

function readInitialTheme(): Theme {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === "light" || stored === "dark") return stored;
  return systemPrefersDark() ? "dark" : "light";
}

export const theme = ref<Theme>(readInitialTheme());

/** True when the visitor can go back to the OS default by clearing the choice. */
export const isExplicit = ref(localStorage.getItem(STORAGE_KEY) !== null);

function apply(value: Theme) {
  document.documentElement.classList.toggle("dark", value === "dark");
  document.documentElement.classList.toggle("light", value === "light");
}

apply(theme.value);

/** Follow the OS changes only while the visitor has not chosen explicitly. */
window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", (event) => {
  if (isExplicit.value) return;
  theme.value = event.matches ? "dark" : "light";
  apply(theme.value);
});

export const isDark = computed(() => theme.value === "dark");

export function toggleTheme(): void {
  theme.value = theme.value === "dark" ? "light" : "dark";
  localStorage.setItem(STORAGE_KEY, theme.value);
  isExplicit.value = true;
  apply(theme.value);
}
