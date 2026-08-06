import L from "leaflet";
import { useEffect } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { Link } from "react-router-dom";

// react-leaflet's default marker icon paths break under Vite bundling —
// point them at the CDN copies instead of relying on webpack-style asset resolution.
const defaultIcon = new L.Icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

const amenityIcon = (color) =>
  new L.DivIcon({
    className: "amenity-marker",
    html: `<span style="background:${color}"></span>`,
    iconSize: [12, 12],
  });

const AMENITY_COLORS = {
  school: "#3b82f6",
  hospital: "#ef4444",
  park: "#22c55e",
  shopping: "#f59e0b",
  transit: "#8b5cf6",
  other: "#6b7280",
};

// Leaflet only reads the `center`/`zoom` props on first mount, so when the
// filtered marker set changes (new city, new price range, etc.) we have to
// explicitly fly the map to the new bounds ourselves.
function FitToMarkers({ markers, skip }) {
  const map = useMap();

  useEffect(() => {
    if (skip || !markers.length) return;

    if (markers.length === 1) {
      map.flyTo([markers[0].latitude, markers[0].longitude], 14, { duration: 0.8 });
      return;
    }

    const bounds = L.latLngBounds(markers.map((m) => [m.latitude, m.longitude]));
    map.flyToBounds(bounds, { padding: [48, 48], maxZoom: 15, duration: 0.8 });
  }, [markers, skip, map]);

  return null;
}

export default function MapView({ markers = [], amenities = [], center, zoom = 12, height = 420 }) {
  const mapCenter = center || (markers[0] ? [markers[0].latitude, markers[0].longitude] : [22.57, 88.36]);

  return (
    <div style={{ height }} className="map-wrapper">
      <MapContainer center={mapCenter} zoom={zoom} scrollWheelZoom={false} style={{ height: "100%", width: "100%" }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {/* Skip auto-fit when a fixed `center` was passed in (e.g. the single-property detail map) */}
        <FitToMarkers markers={markers} skip={Boolean(center)} />
        {markers.map((m) => (
          <Marker key={`prop-${m.id}`} position={[m.latitude, m.longitude]} icon={defaultIcon}>
            <Popup>
              <strong>{m.title}</strong>
              <br />
              ₹{Number(m.price).toLocaleString()} {m.listing_type === "rent" ? "/mo" : ""}
              <br />
              <Link to={`/properties/${m.id}`}>View details</Link>
            </Popup>
          </Marker>
        ))}
        {amenities.map((a) => (
          <Marker
            key={`amenity-${a.id}`}
            position={[a.latitude, a.longitude]}
            icon={amenityIcon(AMENITY_COLORS[a.category] || AMENITY_COLORS.other)}
          >
            <Popup>
              {a.name}
              <br />
              <em>{a.category}</em>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
