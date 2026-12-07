'use client';

import 'leaflet/dist/leaflet.css';
import { MapContainer, TileLayer, Marker, Popup, Polyline } from 'react-leaflet';
import L from 'leaflet';

const numberedIcon = (n: number) =>
  L.divIcon({
    className: 'tripsplit-marker',
    html: `<div style="background:#1e2a4a;color:white;border-radius:9999px;width:26px;height:26px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;border:2px solid white;box-shadow:0 1px 3px rgba(0,0,0,0.3)">${n}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });

interface Stop {
  id: string;
  place_name: string;
  latitude: number | null;
  longitude: number | null;
}

export default function TripMap({ stops }: { stops: Stop[] }) {
  const located = stops.filter((s) => s.latitude != null && s.longitude != null);

  if (located.length === 0) {
    return (
      <div className="flex h-[420px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted text-center">
        <p className="text-sm text-muted-foreground">
          None of your stops have coordinates yet, so the map has nothing to plot.
        </p>
        <p className="text-xs text-muted-foreground">Add latitude/longitude to a stop to see it here — the list view always works regardless.</p>
      </div>
    );
  }

  const center: [number, number] = [located[0].latitude as number, located[0].longitude as number];
  const positions = located.map((s) => [s.latitude as number, s.longitude as number] as [number, number]);

  return (
    <MapContainer center={center} zoom={6} className="tripsplit-map">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Polyline positions={positions} pathOptions={{ color: '#f0632a', weight: 3 }} />
      {located.map((s, i) => (
        <Marker key={s.id} position={[s.latitude as number, s.longitude as number]} icon={numberedIcon(i + 1)}>
          <Popup>{s.place_name}</Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
