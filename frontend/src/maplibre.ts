/**
 * MapLibre GL JS loader, shared by every view that renders a map.
 *
 * The library is pulled from the CDN at runtime rather than bundled, so the
 * loader must be idempotent: two views can be mounted in the same session and
 * must not end up with two copies of the script or two `maplibregl` globals
 * with separate WebGL state. One pending promise is therefore cached.
 */

const MAPLIBRE_VERSION = "4.7.1";
const SCRIPT_URL = `https://unpkg.com/maplibre-gl@${MAPLIBRE_VERSION}/dist/maplibre-gl.js`;
const STYLE_URL = `https://unpkg.com/maplibre-gl@${MAPLIBRE_VERSION}/dist/maplibre-gl.css`;

let pending: Promise<any> | null = null;

export function loadMapLibre(): Promise<any> {
  if ((window as any).maplibregl) return Promise.resolve((window as any).maplibregl);
  if (pending) return pending;

  pending = new Promise((resolve, reject) => {
    if (!document.querySelector(`link[href="${STYLE_URL}"]`)) {
      const link = Object.assign(document.createElement("link"), {
        rel: "stylesheet",
        href: STYLE_URL,
      });
      document.head.append(link);
    }

    const script = Object.assign(document.createElement("script"), {
      src: SCRIPT_URL,
      onload: () => {
        if ((window as any).maplibregl) resolve((window as any).maplibregl);
        else reject(new Error("MapLibre loaded but the global is missing."));
      },
      onerror: () => reject(new Error("MapLibre could not be downloaded.")),
    });
    document.head.append(script);
  });

  // Let a failed download be retried on the next mount instead of caching a
  // rejected promise forever (e.g. the user comes back once back online).
  pending.catch(() => {
    pending = null;
  });

  return pending;
}
