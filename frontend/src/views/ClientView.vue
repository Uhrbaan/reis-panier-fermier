<script setup lang="ts">
import { ref, onMounted, onUnmounted } from "vue";
import { useRouter } from "vue-router";
import { fetchApprovedFarms, paymentMethodLabel, type Farm } from "../api";
import { loadMapLibre } from "../maplibre";

const router = useRouter();
const mapContainer = ref<HTMLElement | null>(null);
const farms = ref<Farm[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);
let map: any = null;

/**
 * Escape text before interpolating it into an `innerHTML` template.
 *
 * Popup content is built as a string rather than with Vue templates, so every
 * producer-controlled value (farm name, product names, units) must be escaped
 * explicitly. The description is *not* escaped here: it is the server-rendered
 * `descriptionHtml`, already sanitised at the write boundary (`ADR-04`).
 */
function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Trim rendered HTML to a popup-sized excerpt without cutting a tag. */
function truncateHtml(html: string, max = 350): string {
  if (html.length <= max) return html;
  const cut = html.slice(0, max);
  const lastClose = cut.lastIndexOf(">");
  return lastClose > 0 ? `${cut.slice(0, lastClose + 1)}…` : "";
}

function buildPopup(farm: Farm): HTMLElement {
  const el = document.createElement("div");
  el.className = "w-80 max-h-96 overflow-y-auto text-gray-900";

  const items = farm.products
    .map((p) => `<li>${esc(p.name)} — ${p.unitPrice.toFixed(2)} CHF / ${esc(p.unit)}</li>`)
    .join("");

  // `bannerUrl` is nullable in SQLite when a farm has no photo yet (`C2-F1`).
  const banner = farm.bannerUrl
    ? `<img src="${esc(farm.bannerUrl)}" alt="${esc(farm.name)}" class="block h-28 w-full object-cover" />`
    : `<div class="flex h-28 w-full items-center justify-center bg-green-50 text-3xl">🌾</div>`;

  // Only the server-rendered, sanitised rendition is injected as HTML.
  const description = truncateHtml(farm.descriptionHtml || "");

  el.innerHTML = `
    ${banner}
    <div class="p-3 space-y-2">
      <div class="flex items-baseline justify-between gap-2">
        <h3 class="text-base font-bold">${esc(farm.name)}</h3>
        <a href="/ferme/${farm.id}" class="shrink-0 text-sm font-semibold text-green-700 hover:underline">ouvrir →</a>
      </div>
      <div class="description-html text-xs leading-relaxed text-gray-700">${description}</div>
      <p class="text-xs"><strong>Paiements :</strong> ${esc(
        farm.paymentMethods.map(paymentMethodLabel).join(", "),
      )}</p>
      <div class="text-xs">
        <strong>Produits :</strong>
        <ul class="mt-1 list-disc pl-4">${items}</ul>
      </div>
    </div>
  `;

  el.querySelector("a")?.addEventListener("click", (e) => {

    e.preventDefault();
    router.push(`/ferme/${farm.id}`);
  });

  return el;
}

onMounted(async () => {
  const maplibregl = await loadMapLibre();
  if (!mapContainer.value) return;

  map = new maplibregl.Map({
    container: mapContainer.value,
    style: "https://tiles.openfreemap.org/styles/liberty",
    center: [7.1619, 46.8065],
    zoom: 12,
  });

  map.addControl(new maplibregl.NavigationControl(), "top-right");

  // Farms come from SQLite through `GET /api/client/farms` (`C1-F1`).
  // The endpoint only ever returns APPROVED farms.
  try {
    farms.value = await fetchApprovedFarms();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Chargement impossible";
    return;
  } finally {
    loading.value = false;
  }

  // Frame every farm instead of a hard-coded centre: a farm added far away is
  // then visible without the visitor having to hunt for it.
  if (farms.value.length > 0) {
    const bounds = new maplibregl.LngLatBounds();
    for (const farm of farms.value) {
      bounds.extend([farm.longitude, farm.latitude]);
    }
    map.fitBounds(bounds, { padding: 80, maxZoom: 13, duration: 0 });
  }

  farms.value.forEach((farm) => {
    const marker = document.createElement("div");
    marker.className =
      "flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-green-700 bg-white text-base shadow";
    marker.textContent = "🌾";

    const popup = new maplibregl.Popup({ offset: 16, maxWidth: "340px" }).setDOMContent(
      buildPopup(farm)
    );

    new maplibregl.Marker({ element: marker })
      .setLngLat([farm.longitude, farm.latitude])
      .setPopup(popup)
      .addTo(map);
  });
});

onUnmounted(() => map?.remove());
</script>

<template>
  <!-- The map is a large block, not the whole viewport: the page keeps a normal
       scroll, which is what makes the footer reachable and the layout coherent
       with the other pages. -->
  <div class="mx-auto max-w-7xl px-4 py-6">
    <div class="mb-4 flex flex-wrap items-end justify-between gap-2">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-ink">Fermes autour de vous</h1>
        <p class="text-sm text-ink-muted">
          Explorez librement, sans position GPS. Cliquez un marqueur pour ouvrir une ferme.
        </p>
      </div>
      <p class="text-xs text-ink-muted">
        <span v-if="loading">Chargement des fermes…</span>
        <span v-else-if="error" class="text-red-600">{{ error }}</span>
        <span v-else>{{ farms.length }} ferme(s) approuvée(s)</span>
      </p>
    </div>

    <div
      ref="mapContainer"
      class="h-[clamp(420px,62vh,720px)] w-full overflow-hidden rounded-2xl border border-line shadow-sm"
    ></div>
  </div>
</template>

<style>
/* Nécessaire pour que la bannière touche les bords du popup MapLibre */
.maplibregl-popup-content {
  padding: 0 !important;
  overflow: hidden;
  border-radius: 0.75rem;
}
</style>