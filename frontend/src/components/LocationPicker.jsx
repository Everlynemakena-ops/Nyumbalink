import L from "leaflet";
import { useEffect, useState } from "react";
import { MapContainer, Marker, TileLayer, useMapEvents } from "react-leaflet";

const pinIcon = new L.Icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

function ClickCapture({ onPick }) {
  useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

/**
 * A small map that lets an agent click to drop a pin instead of typing
 * lat/lng by hand. Controlled: `latitude`/`longitude` are numbers or ""
 * (empty), `onPick(lat, lng)` fires on every click.
 */
export default function LocationPicker({ latitude, longitude, onPick }) {
  // Default view: center of India, zoomed out — until the agent clicks
  // somewhere or has typed coordinates already.
  const fallbackCenter = [22.9734, 78.6569];
  const hasPosition = latitude !== "" && longitude !== "" && !Number.isNaN(Number(latitude)) && !Number.isNaN(Number(longitude));
  const [center] = useState(hasPosition ? [Number(latitude), Number(longitude)] : fallbackCenter);

  return (
    <div className="location-picker">
      <div className="location-picker__map">
        <MapContainer
          center={center}
          zoom={hasPosition ? 14 : 5}
          scrollWheelZoom={false}
          style={{ height: "100%", width: "100%" }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ClickCapture onPick={onPick} />
          {hasPosition && <Marker position={[Number(latitude), Number(longitude)]} icon={pinIcon} />}
        </MapContainer>
      </div>
      <p className="location-picker__hint">
        {hasPosition ? "Click anywhere to move the pin." : "Click on the map to drop a pin at the property's location."}
      </p>
    </div>
  );
}
