"use client";
import { useEffect, useRef } from "react";
import L from "leaflet";
import type { Place } from "@/lib/types";

type Props = {
  places?: Place[];
  picked?: { lat: number; lng: number } | null;
  onPick?: (p: { lat: number; lng: number }) => void;
};

export default function MapView({ places = [], picked, onPick }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current).setView([23.7, 121], 7);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 19 }).addTo(m);
    m.on("click", (e) => onPickRef.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => { m.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const m = map.current, g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    const pts: L.LatLngExpression[] = [];
    for (const p of places) {
      pts.push([p.lat, p.lng]);
      L.circleMarker([p.lat, p.lng], { radius: 9, color: "#3d6a22", fillColor: "#5b8c3a", fillOpacity: 0.9 })
        .bindPopup(`<a href="/places/${p.id}">${p.name.replace(/</g, "&lt;")}</a><br>${p.category.replace(/</g, "&lt;")}`)
        .addTo(g);
    }
    if (picked) {
      L.circleMarker([picked.lat, picked.lng], { radius: 10, color: "#c0392b", fillColor: "#e74c3c", fillOpacity: 0.9 }).addTo(g);
      m.setView([picked.lat, picked.lng], Math.max(m.getZoom(), 14));
    } else if (pts.length) m.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 14 });
  }, [places, picked]);

  return <div ref={el} className="map" />;
}
