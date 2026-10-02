<script setup lang="ts">
import type * as Leaflet from "leaflet";
import type { Place } from "#shared/types";

const props = defineProps<{ places?: Place[]; picked?: { lat: number; lng: number } | null }>();
const emit = defineEmits<{ pick: [p: { lat: number; lng: number }] }>();

const el = ref<HTMLDivElement>();
let L: typeof Leaflet;
let map: Leaflet.Map | null = null;
let layer: Leaflet.LayerGroup | null = null;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function draw() {
  if (!map || !layer) return;
  layer.clearLayers();
  const pts: Leaflet.LatLngExpression[] = [];
  for (const p of props.places ?? []) {
    pts.push([p.lat, p.lng]);
    L.circleMarker([p.lat, p.lng], { radius: 9, color: "#3d6a22", fillColor: "#5b8c3a", fillOpacity: 0.9 })
      .bindPopup(`<a href="/places/${p.id}">${esc(p.name)}</a><br>${esc(p.category)}`).addTo(layer);
  }
  if (props.picked) {
    L.circleMarker([props.picked.lat, props.picked.lng], { radius: 10, color: "#c0392b", fillColor: "#e74c3c", fillOpacity: 0.9 }).addTo(layer);
    map.setView([props.picked.lat, props.picked.lng], Math.max(map.getZoom(), 14));
  } else if (pts.length) map.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 14 });
}

onMounted(async () => {
  L = (await import("leaflet")).default;
  await nextTick();
  if (!el.value) return;
  map = L.map(el.value).setView([23.7, 121], 7);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 19 }).addTo(map);
  map.on("click", (e) => emit("pick", { lat: e.latlng.lat, lng: e.latlng.lng }));
  layer = L.layerGroup().addTo(map);
  draw();
});
onBeforeUnmount(() => { map?.remove(); map = null; });
watch(() => [props.places, props.picked], draw);
</script>

<template><div ref="el" class="map" /></template>
