import { useEffect, useMemo, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  CircleMarker,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const redPropertyIcon = new L.Icon({
  iconUrl:
    "https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png",
  shadowUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

const blueUserIcon = new L.Icon({
  iconUrl:
    "https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-blue.png",
  shadowUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

function distanceKmBetween([lat1, lon1], [lat2, lon2]) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function extractListingAmenities(property) {
  const raw =
    property?.amenities ??
    property?.nearby_amenities ??
    property?.location_detail?.amenities ??
    [];

  if (Array.isArray(raw)) {
    return raw
      .map((item) =>
        typeof item === "string"
          ? item.trim()
          : item?.name || item?.label || item?.title || ""
      )
      .filter(Boolean);
  }

  if (typeof raw === "string") {
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }

  if (raw && typeof raw === "object") {
    return Object.entries(raw)
      .filter(([, enabled]) => Boolean(enabled))
      .map(([key]) => key.replaceAll("_", " "));
  }

  return [];
}

async function fetchNearbyOverpass(lat, lng, radiusMeters) {
  const query = `
    [out:json][timeout:15];
    (
      nwr["amenity"~"school|college|university|hospital|clinic|doctors|pharmacy|bank|atm|marketplace|bus_station"](around:${radiusMeters},${lat},${lng});
      nwr["shop"~"supermarket|mall|convenience|chemist"](around:${radiusMeters},${lat},${lng});
      nwr["healthcare"](around:${radiusMeters},${lat},${lng});
    );
    out center 25;
  `;

  for (const url of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        },
        body: `data=${encodeURIComponent(query)}`,
      });
      if (!res.ok) continue;
      const data = await res.json();
      if (Array.isArray(data?.elements)) {
        return data.elements;
      }
    } catch {
      // Try next Overpass mirror
    }
  }
  return [];
}

export function extractPropertyCoords(property) {
  if (!property) return null;

  const rawLat = property.latitude ?? property.location_detail?.latitude;
  const rawLng = property.longitude ?? property.location_detail?.longitude;

  if (rawLat == null || rawLng == null || rawLat === "" || rawLng === "") {
    return null;
  }

  const lat = Number(rawLat);
  const lng = Number(rawLng);

  if (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  ) {
    return [lat, lng];
  }

  return null;
}

export function buildGoogleMapsDirectionsUrl(destCoords, userCoords) {
  if (!destCoords) return "#";

  const base = "https://www.google.com/maps/dir/?api=1";
  const destination = `&destination=${encodeURIComponent(
    `${destCoords[0]},${destCoords[1]}`
  )}`;

  const origin = userCoords
    ? `&origin=${encodeURIComponent(`${userCoords[0]},${userCoords[1]}`)}`
    : "";

  return `${base}${origin}${destination}&travelmode=driving`;
}

function MapBoundsUpdater({ propertyCoords, userCoords, followUser }) {
  const map = useMap();

  useEffect(() => {
    if (followUser && userCoords) {
      map.setView(userCoords, 16, { animate: true });
    } else if (propertyCoords && userCoords) {
      map.fitBounds(L.latLngBounds([propertyCoords, userCoords]), {
        padding: [45, 45],
        maxZoom: 16,
      });
    } else if (propertyCoords) {
      map.setView(propertyCoords, 15, { animate: true });
    }
  }, [propertyCoords, userCoords, followUser, map]);

  return null;
}

export default function PropertyNavigationMap({
  property,
  height = "360px",
  compact = false,
  externalUserCoords = null,
  onUserCoordsChange = null,
}) {
  const propertyCoords = useMemo(
    () => extractPropertyCoords(property),
    [property]
  );

  const fallbackAmenities = useMemo(
    () => extractListingAmenities(property),
    [property]
  );

  const [mapMode, setMapMode] = useState("normal");
  const [internalUserCoords, setInternalUserCoords] = useState(null);
  const [locating, setLocating] = useState(false);
  const [tracking, setTracking] = useState(false);
  const [followUser, setFollowUser] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [gpsAccuracy, setGpsAccuracy] = useState(null);

  const [routeLine, setRouteLine] = useState([]);
  const [routeSummary, setRouteSummary] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);

  const [amenities, setAmenities] = useState([]);
  const [loadingAmenities, setLoadingAmenities] = useState(false);

  const userCoords = externalUserCoords || internalUserCoords;

  // Continuous GPS tracking
  useEffect(() => {
    if (!tracking) return;

    if (!navigator.geolocation) {
      setLocationError("Your browser does not support GPS.");
      setTracking(false);
      return;
    }

    setLocating(true);
    setLocationError("");

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const coords = [
          position.coords.latitude,
          position.coords.longitude,
        ];

        setInternalUserCoords(coords);
        setGpsAccuracy(position.coords.accuracy);
        setLocating(false);

        if (onUserCoordsChange) {
          onUserCoordsChange(coords);
        }
      },
      (err) => {
        setLocating(false);

        if (err.code === 1) {
          setLocationError(
            "Location permission denied. Enable GPS access in your browser."
          );
        } else if (err.code === 2) {
          setLocationError(
            "Your GPS position is unavailable. Check your device location settings."
          );
        } else if (err.code === 3) {
          setLocationError("GPS request timed out. Try again.");
        } else {
          setLocationError("Unable to retrieve your GPS position.");
        }

        setTracking(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 20000,
        maximumAge: 0,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [tracking, onUserCoordsChange]);

  const startNavigation = () => {
    setLocationError("");
    setFollowUser(true);
    setTracking(true);
  };

  const stopNavigation = () => {
    setTracking(false);
    setFollowUser(false);
    setLocating(false);
  };

  // Calculate route whenever GPS position changes
  useEffect(() => {
    if (!propertyCoords || !userCoords) {
      setRouteLine([]);
      setRouteSummary(null);
      return;
    }

    let cancelled = false;

    const [uLat, uLng] = userCoords;
    const [pLat, pLng] = propertyCoords;

    setRouteLoading(true);

    fetch(
      `https://router.project-osrm.org/route/v1/driving/${uLng},${uLat};${pLng},${pLat}?overview=full&geometries=geojson`
    )
      .then((res) => {
        if (!res.ok) throw new Error("Route service unavailable");
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;

        const route = data?.routes?.[0];

        if (route?.geometry?.coordinates?.length) {
          setRouteLine(
            route.geometry.coordinates.map(([lng, lat]) => [lat, lng])
          );

          setRouteSummary({
            distanceKm: (route.distance / 1000).toFixed(1),
            durationMin: Math.max(1, Math.round(route.duration / 60)),
          });
        } else {
          setRouteLine([userCoords, propertyCoords]);
          setRouteSummary(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRouteLine([userCoords, propertyCoords]);
          setRouteSummary(null);
        }
      })
      .finally(() => {
        if (!cancelled) setRouteLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [propertyCoords, userCoords]);

  // Nearby amenities via OpenStreetMap Overpass (with radius fallback)
  useEffect(() => {
    if (compact || !propertyCoords) return;

    let cancelled = false;
    const [lat, lng] = propertyCoords;

    setLoadingAmenities(true);

    (async () => {
      let elements = await fetchNearbyOverpass(lat, lng, 2500);
      if (!elements.length && !cancelled) {
        elements = await fetchNearbyOverpass(lat, lng, 5000);
      }
      if (cancelled) return;

      const seen = new Set();
      const parsed = [];

      for (const el of elements) {
        const pLat = el.lat ?? el.center?.lat;
        const pLon = el.lon ?? el.center?.lon;
        if (pLat == null || pLon == null) continue;

        const categoryRaw =
          el.tags?.amenity ||
          el.tags?.shop ||
          el.tags?.healthcare ||
          "amenity";
        const category = String(categoryRaw).replaceAll("_", " ");
        const name =
          el.tags?.name ||
          el.tags?.["name:en"] ||
          `Nearby ${category}`;
        const key = `${name.toLowerCase()}|${category.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const distKm = distanceKmBetween([lat, lng], [pLat, pLon]);
        parsed.push({
          id: `${el.type || "el"}-${el.id}`,
          name,
          category,
          distanceKm: distKm,
          coords: [pLat, pLon],
        });
      }

      parsed.sort((a, b) => a.distanceKm - b.distanceKm);
      setAmenities(parsed.slice(0, 10));
    })()
      .catch(() => {
        if (!cancelled) setAmenities([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingAmenities(false);
      });

    return () => {
      cancelled = true;
    };
  }, [propertyCoords, compact]);

  if (!propertyCoords) {
    return (
      <div
        className="alert py-2"
        style={{
          backgroundColor: "#fef3c7",
          color: "#78350f",
          border: "1px solid #f59e0b",
          fontWeight: 600,
        }}
      >
        This property has no valid GPS coordinates. Live navigation cannot start.
      </div>
    );
  }

  return (
    <div>
      {!compact && (
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div className="btn-group btn-group-sm">
            <button
              className={`btn ${
                mapMode === "normal"
                  ? "nyumba-primary-btn"
                  : "nyumba-outline-btn"
              }`}
              onClick={() => setMapMode("normal")}
              type="button"
            >
              Normal Map
            </button>

            <button
              className={`btn ${
                mapMode === "satellite"
                  ? "nyumba-primary-btn"
                  : "nyumba-outline-btn"
              }`}
              onClick={() => setMapMode("satellite")}
              type="button"
            >
              Satellite View
            </button>
          </div>

          <div className="d-flex flex-wrap gap-2">
            {!tracking ? (
              <button
                type="button"
                className="btn nyumba-primary-btn"
                onClick={startNavigation}
              >
                <span>Start Live Navigation</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-danger"
                style={{ color: "#ffffff" }}
                onClick={stopNavigation}
              >
                Stop Navigation
              </button>
            )}

            <a
              href={buildGoogleMapsDirectionsUrl(propertyCoords, userCoords)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn nyumba-outline-btn text-decoration-none"
            >
              Get Directions
            </a>
          </div>
        </div>
      )}

      {locationError && (
        <div
          className="alert py-2"
          style={{
            backgroundColor: "#fef3c7",
            color: "#78350f",
            border: "1px solid #f59e0b",
            fontWeight: 600,
          }}
        >
          {locationError}
        </div>
      )}

      {tracking && (
        <div
          className="alert py-2"
          style={{
            backgroundColor: "#dcfce7",
            color: "#14532d",
            border: "1px solid #22c55e",
            fontWeight: 600,
          }}
        >
          <strong>Live navigation active.</strong>{" "}
          {locating
            ? "Waiting for your GPS position..."
            : userCoords
            ? "Your position is being monitored."
            : "Acquiring GPS signal..."}
          {gpsAccuracy != null && (
            <div className="small">
              GPS accuracy: approximately {Math.round(gpsAccuracy)} metres.
            </div>
          )}
        </div>
      )}

      {routeSummary && (
        <div
          className="alert py-2"
          style={{
            backgroundColor: "#dbeafe",
            color: "#1e3a8a",
            border: "1px solid #3b82f6",
            fontWeight: 600,
          }}
        >
          <strong>Route to property:</strong> {routeSummary.distanceKm} km ·
          Approximately {routeSummary.durationMin} minutes by car.
        </div>
      )}

      {routeLoading && userCoords && (
        <p className="small nyumba-subcopy">Updating route...</p>
      )}

      <div
        className="rounded-3 overflow-hidden border"
        style={{ height, width: "100%" }}
      >
        <MapContainer
          center={propertyCoords}
          zoom={15}
          scrollWheelZoom={!compact}
          style={{ height: "100%", width: "100%" }}
        >
          {mapMode === "satellite" ? (
            <TileLayer
              attribution="Tiles &copy; Esri"
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            />
          ) : (
            <TileLayer
              attribution="&copy; OpenStreetMap contributors"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
          )}

          <MapBoundsUpdater
            propertyCoords={propertyCoords}
            userCoords={userCoords}
            followUser={followUser}
          />

          <Marker position={propertyCoords} icon={redPropertyIcon}>
            <Popup>
              <strong>{property?.title || "Viewing Destination"}</strong>
              <div className="small">
                {property?.location_detail?.display_name || ""}
              </div>
            </Popup>
          </Marker>

          {userCoords && (
            <>
              <Marker position={userCoords} icon={blueUserIcon}>
                <Popup>
                  <strong>Your Current Location</strong>
                  <div className="small">GPS position</div>
                </Popup>
              </Marker>

              <CircleMarker
                center={userCoords}
                radius={10}
                pathOptions={{
                  color: "#2563eb",
                  fillColor: "#3b82f6",
                  fillOpacity: 0.2,
                }}
              />
            </>
          )}

          {routeLine.length > 1 && (
            <Polyline
              positions={routeLine}
              pathOptions={{
                color: "#2563eb",
                weight: 5,
                opacity: 0.85,
              }}
            />
          )}

          {!compact &&
            amenities.map((item) => (
              <CircleMarker
                key={item.id}
                center={item.coords}
                radius={6}
                pathOptions={{
                  color: "#047857",
                  fillColor: "#10b981",
                  fillOpacity: 0.9,
                }}
              >
                <Popup>
                  <strong>{item.name}</strong>
                  <div className="small">
                    {item.category} ({item.distanceKm.toFixed(1)} km)
                  </div>
                </Popup>
              </CircleMarker>
            ))}
        </MapContainer>
      </div>

      {!compact && (
        <div className="mt-3 small">
          <span className="me-3">🔴 Property destination</span>
          <span className="me-3">🔵 Your GPS position</span>
          <span>🟢 Nearby amenities</span>

          <div
            className="mt-2 p-3 rounded-3"
            style={{
              backgroundColor: "var(--surface-subtle, transparent)",
              border: "1px solid var(--border-subtle, #cbd5e1)",
            }}
          >
            <strong>Nearby Schools, Hospitals &amp; Shopping Centres</strong>

            {loadingAmenities ? (
              <p className="nyumba-subcopy mb-0 mt-1">
                Searching nearby map amenities...
              </p>
            ) : amenities.length ? (
              <div className="d-flex flex-wrap gap-2 mt-2">
                {amenities.map((item) => (
                  <span key={item.id} className="nyumba-amenity-chip">
                    {item.name} · {item.category} ({item.distanceKm.toFixed(1)}{" "}
                    km)
                  </span>
                ))}
              </div>
            ) : fallbackAmenities.length ? (
              <div className="d-flex flex-wrap gap-2 mt-2">
                {fallbackAmenities.map((label, idx) => (
                  <span key={idx} className="nyumba-amenity-chip">
                    {label}
                  </span>
                ))}
              </div>
            ) : (
              <p className="nyumba-subcopy mb-0 mt-1">
                No mapped schools, hospitals, or shops found within 5 km of this
                pin.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}