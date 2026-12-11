import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useState } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";

const KENYA_BOUNDS = [
  [-5.2, 33.4],
  [6.0, 42.5],
];

const SECTION_58_NAKURU = {
  label: "Section 58, Nakuru",
  lat: -0.2854,
  lng: 36.0925,
};

const pinIcon = new L.Icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

function ClickCapture({ onSelectCoords }) {
  useMapEvents({
    click(e) {
      onSelectCoords(
        Number(e.latlng.lat.toFixed(6)),
        Number(e.latlng.lng.toFixed(6))
      );
    },
  });
  return null;
}

function RecenterOnPosition({ lat, lng }) {
  const map = useMap();
  useEffect(() => {
    if (typeof lat === "number" && typeof lng === "number" && !Number.isNaN(lat) && !Number.isNaN(lng)) {
      map.setView([lat, lng], Math.max(map.getZoom(), 15));
    }
  }, [lat, lng, map]);
  return null;
}

export default function LocationPicker({ latitude, longitude, onPick, onChange }) {
  const fallbackCenter = [-0.0236, 37.9062];
  const emitCoords = onPick || onChange || (() => {});

  const hasPosition =
    latitude !== "" &&
    latitude !== null &&
    latitude !== undefined &&
    longitude !== "" &&
    longitude !== null &&
    longitude !== undefined &&
    !Number.isNaN(Number(latitude)) &&
    !Number.isNaN(Number(longitude));

  const parsedLat = hasPosition ? Number(latitude) : null;
  const parsedLng = hasPosition ? Number(longitude) : null;
  const [initialCenter] = useState(
    hasPosition ? [parsedLat, parsedLng] : fallbackCenter
  );

  const handleManualLatChange = (e) => {
    const raw = e.target.value;
    if (raw === "") {
      emitCoords("", longitude ?? "");
      return;
    }
    const num = Number(raw);
    emitCoords(Number.isNaN(num) ? raw : num, longitude ?? "");
  };

  const handleManualLngChange = (e) => {
    const raw = e.target.value;
    if (raw === "") {
      emitCoords(latitude ?? "", "");
      return;
    }
    const num = Number(raw);
    emitCoords(latitude ?? "", Number.isNaN(num) ? raw : num);
  };

  return (
    <div className="location-picker">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
        <span className="small fw-semibold">
          Click the map or enter coordinates provided by the landlord:
        </span>
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary"
          onClick={() => emitCoords(SECTION_58_NAKURU.lat, SECTION_58_NAKURU.lng)}
        >
          Jump to {SECTION_58_NAKURU.label}
        </button>
      </div>

      <div className="row g-2 mb-2">
        <div className="col-sm-6">
          <label htmlFor="picker_latitude" className="form-label small fw-bold mb-1">
            Latitude
          </label>
          <input
            id="picker_latitude"
            type="number"
            step="any"
            className="form-control form-control-sm"
            placeholder="e.g. -0.2854"
            value={latitude ?? ""}
            onChange={handleManualLatChange}
          />
        </div>
        <div className="col-sm-6">
          <label htmlFor="picker_longitude" className="form-label small fw-bold mb-1">
            Longitude
          </label>
          <input
            id="picker_longitude"
            type="number"
            step="any"
            className="form-control form-control-sm"
            placeholder="e.g. 36.0925"
            value={longitude ?? ""}
            onChange={handleManualLngChange}
          />
        </div>
      </div>

      <div
        className="location-picker__map"
        style={{ height: "320px", width: "100%", borderRadius: "0.65rem", overflow: "hidden" }}
      >
        <MapContainer
          center={initialCenter}
          zoom={hasPosition ? 15 : 7.5}
          minZoom={6}
          maxBounds={KENYA_BOUNDS}
          maxBoundsViscosity={1.0}
          scrollWheelZoom={false}
          style={{ height: "100%", width: "100%" }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ClickCapture onSelectCoords={emitCoords} />
          <RecenterOnPosition lat={parsedLat} lng={parsedLng} />
          {hasPosition && <Marker position={[parsedLat, parsedLng]} icon={pinIcon} />}
        </MapContainer>
      </div>

      <p className="location-picker__hint small text-muted mt-1 mb-0">
        {hasPosition
          ? `Pinned at ${parsedLat}, ${parsedLng} — click anywhere or edit the fields above to adjust.`
          : "Click on the map or enter latitude and longitude to pin the property."}
      </p>
    </div>
  );
}