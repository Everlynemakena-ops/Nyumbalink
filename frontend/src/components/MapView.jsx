
import L from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  Circle,
  useMap,
} from "react-leaflet";
import { Link } from "react-router-dom";

const KENYA_CENTER = [-1.2921, 36.8219];

const defaultIcon = new L.Icon({
  iconUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

const userIcon = new L.DivIcon({
  className: "nyumba-user-marker",
  html: `
    <div style="
      width:20px;
      height:20px;
      background:#2563eb;
      border:4px solid white;
      border-radius:50%;
      box-shadow:0 0 0 7px rgba(37,99,235,.2);
    "></div>
  `,
  iconSize: [20, 20],
  iconAnchor: [10, 10],
});

const amenityColors = {
  school: "#3b82f6",
  hospital: "#ef4444",
  park: "#22c55e",
  shopping: "#f59e0b",
  transit: "#8b5cf6",
  other: "#6b7280",
};

const amenityIcon = (category) => {
  const color = amenityColors[category] || amenityColors.other;

  return new L.DivIcon({
    className: "amenity-marker",
    html: `
      <span style="
        display:block;
        width:12px;
        height:12px;
        background:${color};
        border:2px solid white;
        border-radius:50%;
        box-shadow:0 1px 5px #555;
      "></span>
    `,
    iconSize: [12, 12],
  });
};

function isValidLatLng(lat, lng) {
  const latitude = Number(lat);
  const longitude = Number(lng);

  return (
    lat !== null &&
    lat !== undefined &&
    lat !== "" &&
    lng !== null &&
    lng !== undefined &&
    lng !== "" &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

function MapController({ location, markers, center }) {
  const map = useMap();

  useEffect(() => {
    if (location) {
      map.flyTo(
        [location.latitude, location.longitude],
        16,
        { duration: 1 }
      );
      return;
    }

    if (center) {
      map.setView(center, map.getZoom());
    }
  }, [location, center, map]);

  useEffect(() => {
    if (!center && markers.length === 1) {
      map.flyTo(
        [
          Number(markers[0].latitude),
          Number(markers[0].longitude),
        ],
        14
      );
    }

    if (!center && markers.length > 1) {
      const bounds = L.latLngBounds(
        markers.map((item) => [
          Number(item.latitude),
          Number(item.longitude),
        ])
      );

      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [40, 40] });
      }
    }
  }, [markers, center, map]);

  return null;
}

export default function MapView({
  markers = [],
  amenities = [],
  center,
  zoom = 14,
  height = 380,
  enableUserLocation = false,
}) {
  const [userLocation, setUserLocation] = useState(null);
  const [tracking, setTracking] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [locating, setLocating] = useState(false);

  const watchId = useRef(null);

  const validMarkers = useMemo(
    () =>
      markers.filter((item) =>
        isValidLatLng(item.latitude, item.longitude)
      ),
    [markers]
  );

  const validAmenities = useMemo(
    () =>
      amenities.filter((item) =>
        isValidLatLng(item.latitude, item.longitude)
      ),
    [amenities]
  );

  const validCenter =
    Array.isArray(center) &&
    isValidLatLng(center[0], center[1])
      ? [Number(center[0]), Number(center[1])]
      : null;

  const mapCenter = validCenter
    ? validCenter
    : validMarkers.length
      ? [
          Number(validMarkers[0].latitude),
          Number(validMarkers[0].longitude),
        ]
      : KENYA_CENTER;

  const property = validMarkers[0];

  const directionsUrl = property
    ? userLocation
      ? `https://www.google.com/maps/dir/?api=1&origin=${userLocation.latitude},${userLocation.longitude}&destination=${property.latitude},${property.longitude}&travelmode=driving`
      : `https://www.google.com/maps/dir/?api=1&destination=${property.latitude},${property.longitude}&travelmode=driving`
    : null;

  const stopTracking = () => {
    if (
      watchId.current !== null &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(watchId.current);
    }

    watchId.current = null;
    setTracking(false);
    setLocating(false);
  };

  const startTracking = () => {
    if (!navigator.geolocation) {
      setLocationError(
        "Your browser does not support GPS location."
      );
      return;
    }

    if (watchId.current !== null) {
      stopTracking();
      return;
    }

    setLocationError("");
    setLocating(true);

    watchId.current = navigator.geolocation.watchPosition(
      (position) => {
        setUserLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        });

        setTracking(true);
        setLocating(false);
        setLocationError("");
      },
      (error) => {
        const messages = {
          1: "Location permission denied. Enable location access in your browser.",
          2: "Your current location is unavailable. Try again.",
          3: "Location request timed out. Try again.",
        };

        setLocationError(
          messages[error.code] || "Unable to access your location."
        );

        stopTracking();
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 20000,
      }
    );
  };

  useEffect(() => {
    return () => {
      if (
        watchId.current !== null &&
        navigator.geolocation
      ) {
        navigator.geolocation.clearWatch(watchId.current);
      }
    };
  }, []);

  return (
    <div className="nyumba-map-section">

      {enableUserLocation && (
        <div className="d-flex flex-wrap gap-2 mb-3">

          <button
            type="button"
            className="btn btn-sm"
            style={{
              background: "#7a1c31",
              color: "white",
              borderRadius: "8px",
              fontWeight: 600,
            }}
            onClick={startTracking}
            disabled={locating}
          >
            {locating
              ? "Finding Location..."
              : tracking
                ? "Stop Live Location"
                : "Show My Live Location"}
          </button>

          {directionsUrl && (
            <a
              href={directionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-outline-secondary btn-sm"
            >
              Get Directions
            </a>
          )}
        </div>
      )}

      {locationError && (
        <div className="alert alert-warning small py-2">
          {locationError}
        </div>
      )}

      {userLocation && (
        <div className="small mb-2 text-success">
          ● Live GPS location active.
          Accuracy: approximately{" "}
          {Math.round(userLocation.accuracy)} metres.
        </div>
      )}

      <div
        className="rounded-3 overflow-hidden border"
        style={{ height, width: "100%" }}
      >
        <MapContainer
          center={mapCenter}
          zoom={zoom}
          scrollWheelZoom={true}
          style={{
            height: "100%",
            width: "100%",
            zIndex: 1,
          }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <MapController
            location={userLocation}
            markers={validMarkers}
            center={validCenter}
          />

          {validMarkers.map((item) => (
            <Marker
              key={`property-${item.id}`}
              position={[
                Number(item.latitude),
                Number(item.longitude),
              ]}
              icon={defaultIcon}
            >
              <Popup>
                <strong>{item.title || "Rental Property"}</strong>
                <br />
                KES{" "}
                {Number(
                  item.price ?? item.monthly_rent ?? 0
                ).toLocaleString()}
                <br />
                <Link to={`/properties/${item.id}`}>
                  View Property Details
                </Link>
              </Popup>
            </Marker>
          ))}

          {validAmenities.map((item, index) => (
            <Marker
              key={`amenity-${item.id ?? index}`}
              position={[
                Number(item.latitude),
                Number(item.longitude),
              ]}
              icon={amenityIcon(item.category)}
            >
              <Popup>
                <strong>{item.name}</strong>
                <br />
                {item.category}
              </Popup>
            </Marker>
          ))}

          {userLocation && (
            <>
              <Circle
                center={[
                  userLocation.latitude,
                  userLocation.longitude,
                ]}
                radius={userLocation.accuracy}
                pathOptions={{
                  color: "#2563eb",
                  fillColor: "#3b82f6",
                  fillOpacity: 0.12,
                }}
              />

              <Marker
                position={[
                  userLocation.latitude,
                  userLocation.longitude,
                ]}
                icon={userIcon}
              >
                <Popup>
                  <strong>Your Current Location</strong>
                  <br />
                  You are here.
                </Popup>
              </Marker>
            </>
          )}
        </MapContainer>
      </div>

      <div className="d-flex flex-wrap gap-3 mt-3 small">
        <span>📍 Property</span>
        <span>🔵 Your Location</span>
        <span>🔴 Hospital</span>
        <span>🟢 Park</span>
        <span>🟡 Shopping</span>
        <span>🟣 Transport</span>
      </div>

    </div>
  );
}
