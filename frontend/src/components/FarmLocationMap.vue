<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { loadMapLibre } from "../maplibre";

/**
 * Read-only location preview (`C3-F1`).
 *
 * The address is geocoded server-side (`ADR-02`), and a geocoder can answer
 * confidently and wrongly: it returns the *centroid* of a postal code when the
 * street is unknown, which can put a farm in the middle of Lake Neuchâtel. The
 * coordinates are therefore shown on a map next to the approve button, so the
 * administrator can spot an implausible pin before publishing the storefront.
 *
 * One Map instance per component, created once and then re-centred when the
 * farm changes. The *parent* owns the lifecycle: mount it for one farm at a
 * time, since one WebGL context per pending farm would exhaust the browser's
 * (fairly small) limit on canvases.
 */

const props = defineProps<{
  latitude: number;
  longitude: number;
  label: string;
}>();

const container = ref<HTMLElement | null>(null);
const failed = ref(false);
const ready = ref(false);
let map: any = null;

/** Last coordinates the map was centred on, so the watcher can skip no-op moves. */
let centredOn: { lat: number; lng: number } | null = null;

onMounted(async () => {
  let maplibregl: any;
  try {
    maplibregl = await loadMapLibre();
  } catch (error) {
    failed.value = true;
    console.warn("[FarmLocationMap] MapLibre unavailable:", error);
    return;
  }
  if (!container.value) return;

  try {
    map = new maplibregl.Map({
      container: container.value,
      style: "https://tiles.openfreemap.org/styles/liberty",
      center: [props.longitude, props.latitude],
      zoom: 15,
      // The preview is a sanity check, not a browsing surface: keep it inert so
      // the visible map does not trap the page scroll on a farm list.
      interactive: false,
    });
  } catch (error) {
    failed.value = true;
    console.warn("[FarmLocationMap] map unavailable:", error);
    return;
  }

  map.on("load", () => {
    ready.value = true;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-left");
  });

  const marker = document.createElement("div");
  marker.className =
    "flex h-8 w-8 items-center justify-center rounded-full border-2 border-green-700 bg-white text-base shadow";
  marker.textContent = "🌾";
  marker.title = props.label;

  new maplibregl.Marker({ element: marker })
    .setLngLat([props.longitude, props.latitude])
    .setPopup(new maplibregl.Popup({ offset: 16 }).setText(props.label))
    .addTo(map);

  centredOn = { lat: props.latitude, lng: props.longitude };
});

watch(
  () => [props.latitude, props.longitude] as const,
  ([latitude, longitude]) => {
    if (!map) return;
    if (centredOn?.lat === latitude && centredOn?.lng === longitude) return;
    centredOn = { lat: latitude, lng: longitude };
    map.jumpTo({ center: [longitude, latitude], zoom: 15 });
  }
);

onBeforeUnmount(() => {
  map?.remove();
  map = null;
});
</script>

<template>
  <figure class="overflow-hidden rounded-xl border border-line bg-surface">
    <div v-if="failed" class="flex h-52 items-center justify-center p-4 text-center text-sm text-ink-muted">
      Aperçu cartographique indisponible.
      <br />
      Vérifie les coordonnées manuellement : {{ latitude.toFixed(4) }}, {{ longitude.toFixed(4) }}
    </div>
    <div v-else ref="container" class="h-52 w-full">
      <div v-if="!ready" class="flex h-full items-center justify-center text-sm text-ink-muted">
        Chargement de la carte…
      </div>
    </div>
    <figcaption class="border-t border-line bg-surface-muted px-3 py-1.5 text-xs text-ink-muted">
      Position géocodée depuis l'adresse — vérifie qu'elle tombe bien sur une exploitation.
    </figcaption>
  </figure>
</template>
