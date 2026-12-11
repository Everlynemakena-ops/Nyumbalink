import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  CircleMarker,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import apiClient, { extractErrorMessage } from "../api";
import { useTheme } from "./Theme.jsx";
import PropertyNavigationMap, {
  buildGoogleMapsDirectionsUrl,
  extractPropertyCoords,
} from "../components/PropertyNavigationMap";

// Fix default Leaflet marker icons in Vite/Webpack builds
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

// Fallback center (Nairobi, Kenya) when no coordinates are available
const DEFAULT_KENYA_CENTER = [-1.286389, 36.817223];

function formatKes(value) {
  const num = Number(value || 0);
  return `KES ${num.toLocaleString("en-KE")}`;
}

function MapViewportController({ center, zoom }) {
  const map = useMap();
  useEffect(() => {
    if (center && Array.isArray(center) && center.length === 2) {
      map.setView(center, zoom, { animate: true });
    }
  }, [center, zoom, map]);
  return null;
}

export default function HunterActivityPage() {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const [activeTab, setActiveTab] = useState("viewings");
  const [viewings, setViewings] = useState([]);
  const [shortlist, setShortlist] = useState([]);
  const [compareItems, setCompareItems] = useState([]);
  const [applications, setApplications] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [copiedViewingId, setCopiedViewingId] = useState(null);

  // Interactive Map & Live Location state
  const [selectedPropertyId, setSelectedPropertyId] = useState(null);
  const [activeNavigationViewing, setActiveNavigationViewing] = useState(null);
  const [userLocation, setUserLocation] = useState(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");

  const loadAllActivity = useCallback(async () => {
    setLoading(true);
    setError("");

    const [viewingsRes, shortlistRes, compareRes, applicationsRes] =
      await Promise.allSettled([
        apiClient.get("/viewings/"),
        apiClient.get("/shortlist/"),
        apiClient.get("/shortlist/compare/"),
        apiClient.get("/applications/"),
      ]);

    const failed = [];
    let loadedShortlist = [];

    if (viewingsRes.status === "fulfilled") {
      const data = viewingsRes.value.data;
      setViewings(
        Array.isArray(data) ? data : data?.results || data?.items || []
      );
    } else {
      failed.push("Viewings");
      console.error("Viewings API error:", viewingsRes.reason);
    }

    if (shortlistRes.status === "fulfilled") {
      const data = shortlistRes.value.data;
      loadedShortlist = Array.isArray(data)
        ? data
        : data?.results || data?.items || [];
      setShortlist(loadedShortlist);
    } else {
      failed.push("Shortlist");
      console.error("Shortlist API error:", shortlistRes.reason);
    }

    if (compareRes.status === "fulfilled") {
      const data = compareRes.value.data;
      setCompareItems(
        Array.isArray(data) ? data : data?.items || data?.results || []
      );
    } else if (compareRes.reason?.response?.status === 404) {
      // Fallback if /shortlist/compare/ endpoint is not defined on backend
      setCompareItems(
        loadedShortlist.filter((item) => Boolean(item.is_selected_for_compare))
      );
    } else {
      failed.push("Comparison");
      console.error("Comparison API error:", compareRes.reason);
    }

    if (applicationsRes.status === "fulfilled") {
      const data = applicationsRes.value.data;
      setApplications(
        Array.isArray(data) ? data : data?.results || data?.items || []
      );
    } else {
      failed.push("Applications");
      console.error("Applications API error:", applicationsRes.reason);
    }

    if (failed.length > 0) {
      setError(`Could not load: ${failed.join(", ")}. Check your backend.`);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    loadAllActivity();
  }, [loadAllActivity]);

  const handleCopyMeetingLink = async (viewingId, link) => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedViewingId(viewingId);
      setFeedback("Meeting link copied to clipboard.");
      setTimeout(() => {
        setCopiedViewingId((prev) => (prev === viewingId ? null : prev));
      }, 2000);
    } catch {
      setError("Could not copy link automatically. Please open Join Call.");
    }
  };

  // Request house hunter's live GPS location only when user clicks
  const handleShareLiveLocation = () => {
    if (!navigator.geolocation) {
      setLocationError("Geolocation is not supported by your browser.");
      return;
    }
    setLocating(true);
    setLocationError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = [pos.coords.latitude, pos.coords.longitude];
        setUserLocation(coords);
        setLocating(false);
        setFeedback(
          "Live location shared. Directions now start from your current position."
        );
      },
      (geoErr) => {
        setLocating(false);
        if (geoErr.code === 1) {
          setLocationError(
            "Location permission denied. Enable location access in your browser settings to navigate from your spot."
          );
        } else {
          setLocationError("Unable to retrieve your current location right now.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  // Cancel a viewing request
  const handleCancelViewing = async (viewingId) => {
    try {
      await apiClient.patch(`/viewings/${viewingId}/`, { status: "cancelled" });
      if (activeNavigationViewing?.id === viewingId) {
        setActiveNavigationViewing(null);
      }
      setFeedback("Viewing request cancelled.");
      await loadAllActivity();
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to cancel viewing."));
    }
  };

  // Remove item from shortlist (preserved)
  const handleRemoveShortlist = async (shortlistId) => {
    try {
      await apiClient.delete(`/shortlist/${shortlistId}/`);
      setFeedback("Property removed from your shortlist.");
      await loadAllActivity();
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to remove from shortlist."));
    }
  };

  // Toggle comparison checkbox on shortlist item (preserved)
  const handleToggleCompare = async (item) => {
    const nextValue = !item.is_selected_for_compare;
    if (nextValue && compareItems.length >= 4) {
      setError("You can compare up to 4 properties side-by-side at a time.");
      return;
    }
    try {
      setError("");
      await apiClient.patch(`/shortlist/${item.id}/`, {
        is_selected_for_compare: nextValue,
      });
      await loadAllActivity();
    } catch (err) {
      setError(extractErrorMessage(err, "Could not update comparison selection."));
    }
  };

  // Shortlisted properties that have valid latitude/longitude coordinates
  const mappableShortlist = useMemo(() => {
    return shortlist
      .map((item) => {
        const prop = item.property_detail;
        const coords = extractPropertyCoords(prop);
        return coords ? { item, prop, coords } : null;
      })
      .filter(Boolean);
  }, [shortlist]);

  // Currently selected shortlisted property on map
  const selectedEntry = useMemo(() => {
    if (!mappableShortlist.length) return null;
    return (
      mappableShortlist.find((entry) => entry.prop.id === selectedPropertyId) ||
      mappableShortlist[0]
    );
  }, [mappableShortlist, selectedPropertyId]);

  const mapCenter = useMemo(() => {
    if (selectedEntry) return selectedEntry.coords;
    if (userLocation) return userLocation;
    return DEFAULT_KENYA_CENTER;
  }, [selectedEntry, userLocation]);

  const mapZoom = selectedEntry ? 14 : userLocation ? 13 : 11;

  const pageClass = `nyumba-hunter-activity py-4 ${
    isDark ? "nyumba-ha--dark" : "nyumba-ha--light"
  }`;

  const themeStyles = (
    <style>{`
      .nyumba-hunter-activity {
        --nyumba-burgundy: #7a1c31;
        --nyumba-burgundy-dark: #5c1324;
        --nyumba-burgundy-light: #992640;
        --nyumba-burgundy-rgb: 122, 28, 49;
        min-height: 100%;
        background-color: var(--page-bg);
        color: var(--nyumba-text);
      }
      .nyumba-ha--light {
        --page-bg: #fffdfd;
        --surface-card: #ffffff;
        --surface-subtle: #fbf9fa;
        --surface-thead: #f8f9fa;
        --surface-tab-idle: #f3eef0;
        --border-subtle: rgba(122, 28, 49, 0.16);
        --border-input: #d6c8cc;
        --nyumba-text: #0f172a;
        --nyumba-text-soft: #334155;
        --badge-soft-bg: rgba(122, 28, 49, 0.1);
        --badge-soft-border: rgba(122, 28, 49, 0.24);
      }
      .nyumba-ha--dark {
        --page-bg: #111114;
        --surface-card: #18181b;
        --surface-subtle: #222226;
        --surface-thead: #222226;
        --surface-tab-idle: #222226;
        --border-subtle: #33333a;
        --border-input: #475569;
        --nyumba-text: #f8fafc;
        --nyumba-text-soft: #cbd5e1;
        --badge-soft-bg: rgba(253, 164, 175, 0.14);
        --badge-soft-border: rgba(253, 164, 175, 0.35);
      }
      .nyumba-hunter-activity h1,
      .nyumba-hunter-activity h2,
      .nyumba-hunter-activity h3,
      .nyumba-hunter-activity h4,
      .nyumba-hunter-activity h5,
      .nyumba-hunter-activity h6,
      .nyumba-hunter-activity p,
      .nyumba-hunter-activity label,
      .nyumba-hunter-activity span:not(.badge),
      .nyumba-hunter-activity td,
      .nyumba-hunter-activity th,
      .nyumba-hunter-activity strong {
        color: var(--nyumba-text);
      }
      .nyumba-ha-muted {
        color: var(--nyumba-text-soft) !important;
      }
      .nyumba-ha-card {
        background-color: var(--surface-card) !important;
        border: 1px solid var(--border-subtle) !important;
        border-radius: 1.1rem;
        color: var(--nyumba-text) !important;
        box-shadow: 0 12px 28px -16px rgba(0, 0, 0, 0.25);
      }
      .nyumba-ha-subtle {
        background-color: var(--surface-subtle) !important;
        border-color: var(--border-subtle) !important;
        color: var(--nyumba-text) !important;
      }
      .nyumba-ha-tab {
        background-color: var(--surface-tab-idle) !important;
        color: var(--nyumba-text) !important;
        border: 1px solid var(--border-subtle) !important;
        font-weight: 600;
      }
      .nyumba-ha-tab.active {
        background: linear-gradient(135deg, var(--nyumba-burgundy-light), var(--nyumba-burgundy-dark)) !important;
        color: #ffffff !important;
        border-color: transparent !important;
      }
      .nyumba-ha-table {
        color: var(--nyumba-text) !important;
        border-color: var(--border-subtle) !important;
      }
      .nyumba-ha-table thead th {
        background-color: var(--surface-thead) !important;
        color: var(--nyumba-text) !important;
        border-color: var(--border-subtle) !important;
      }
      .nyumba-ha-table tbody td {
        background-color: var(--surface-card) !important;
        color: var(--nyumba-text) !important;
        border-color: var(--border-subtle) !important;
      }
      .nyumba-ha-price-badge {
        background-color: var(--badge-soft-bg) !important;
        border: 1px solid var(--badge-soft-border) !important;
        color: var(--nyumba-text) !important;
        font-weight: 700;
      }
      .nyumba-popup-stack {
        position: fixed;
        top: 84px;
        right: 1.25rem;
        z-index: 1080;
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
        max-width: min(420px, calc(100vw - 2.5rem));
      }
      .nyumba-toast-success {
        background: #ecfdf5 !important;
        color: #064e3b !important;
        border: 2px solid #10b981 !important;
        border-left: 6px solid #059669 !important;
        border-radius: 0.85rem;
        padding: 0.8rem 1rem;
        box-shadow: 0 16px 34px -10px rgba(0, 0, 0, 0.45);
      }
      .nyumba-toast-error {
        background: #fef2f2 !important;
        color: #7f1d1d !important;
        border: 2px solid #ef4444 !important;
        border-left: 6px solid #dc2626 !important;
        border-radius: 0.85rem;
        padding: 0.8rem 1rem;
        box-shadow: 0 16px 34px -10px rgba(0, 0, 0, 0.45);
      }
      .nyumba-toast-text {
        color: inherit !important;
        font-weight: 700;
        font-size: 0.9rem;
        line-height: 1.4;
      }
      .nyumba-toast-close {
        background: transparent !important;
        border: none !important;
        color: inherit !important;
        font-weight: 800;
        font-size: 1.1rem;
        line-height: 1;
        padding: 0 0.25rem;
        cursor: pointer;
      }
    `}</style>
  );

  return (
    <div className={pageClass}>
      {themeStyles}

      {(feedback || error) && (
        <div className="nyumba-popup-stack" aria-live="polite">
          {feedback && (
            <div
              className="nyumba-toast-success d-flex align-items-center justify-content-between gap-3"
              role="status"
            >
              <span className="nyumba-toast-text">{feedback}</span>
              <button
                type="button"
                className="nyumba-toast-close"
                aria-label="Dismiss message"
                onClick={() => setFeedback("")}
              >
                &times;
              </button>
            </div>
          )}
          {error && (
            <div
              className="nyumba-toast-error d-flex align-items-center justify-content-between gap-3"
              role="alert"
            >
              <span className="nyumba-toast-text">{error}</span>
              <button
                type="button"
                className="nyumba-toast-close"
                aria-label="Dismiss error"
                onClick={() => setError("")}
              >
                &times;
              </button>
            </div>
          )}
        </div>
      )}

      <div className="container">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h2 className="fw-bold mb-1">My House Hunting Activity</h2>
            <p className="nyumba-ha-muted mb-0">
              Track viewing confirmations, navigate confirmed physical viewings,
              explore shortlisted homes, and compare options.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-outline-primary btn-sm"
            onClick={loadAllActivity}
            disabled={loading}
          >
            {loading ? "Refreshing..." : "Refresh Status"}
          </button>
        </div>

        {/* Navigation Tabs */}
        <ul className="nav nav-pills mb-4 gap-2">
          <li className="nav-item">
            <button
              type="button"
              className={`nav-link nyumba-ha-tab ${
                activeTab === "viewings" ? "active" : ""
              }`}
              onClick={() => setActiveTab("viewings")}
            >
              Viewings ({viewings.length})
            </button>
          </li>
          <li className="nav-item">
            <button
              type="button"
              className={`nav-link nyumba-ha-tab ${
                activeTab === "shortlist" ? "active" : ""
              }`}
              onClick={() => setActiveTab("shortlist")}
            >
              Shortlist &amp; Map ({shortlist.length})
            </button>
          </li>
          <li className="nav-item">
            <button
              type="button"
              className={`nav-link nyumba-ha-tab ${
                activeTab === "compare" ? "active" : ""
              }`}
              onClick={() => setActiveTab("compare")}
            >
              Side-by-Side Compare ({compareItems.length})
            </button>
          </li>
          <li className="nav-item">
            <button
              type="button"
              className={`nav-link nyumba-ha-tab ${
                activeTab === "applications" ? "active" : ""
              }`}
              onClick={() => setActiveTab("applications")}
            >
              Applications ({applications.length})
            </button>
          </li>
        </ul>

        {/* TAB 1: VIEWINGS & CONFIRMED PHYSICAL VIEWING LIVE NAVIGATION */}
        {activeTab === "viewings" && (
          <>
            {activeNavigationViewing && (
              <div className="card nyumba-ha-card border-primary mb-4">
                <div className="card-body">
                  {locationError && (
                    <div className="alert alert-warning py-2 small mb-3 text-dark">
                      {locationError}
                    </div>
                  )}

                  <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
                    <div>
                      <span className="badge bg-success text-white mb-1">
                        Confirmed Physical Viewing • Live Navigation
                      </span>
                      <h5 className="card-title fw-bold mb-1">
                        {activeNavigationViewing.property_detail?.title ||
                          "Property"}
                      </h5>
                      <div className="small nyumba-ha-muted">
                        {activeNavigationViewing.preferred_date} (
                        {activeNavigationViewing.preferred_time_slot}) •{" "}
                        {activeNavigationViewing.property_detail
                          ?.location_detail?.display_name || ""}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary"
                      onClick={() => setActiveNavigationViewing(null)}
                    >
                      Hide Live Map
                    </button>
                  </div>

                  <PropertyNavigationMap
                    property={activeNavigationViewing.property_detail}
                    height="360px"
                    externalUserCoords={userLocation}
                    onUserCoordsChange={setUserLocation}
                  />
                </div>
              </div>
            )}

            <div className="card nyumba-ha-card">
              <div className="card-body">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h5 className="card-title mb-0">Scheduled Viewings</h5>
                  {shortlist.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary"
                      onClick={() => setActiveTab("shortlist")}
                    >
                      Open Shortlist Map &amp; Directions
                    </button>
                  )}
                </div>

                {loading ? (
                  <p className="nyumba-ha-muted">
                    Loading your viewing requests...
                  </p>
                ) : viewings.length === 0 ? (
                  <div className="text-center py-4">
                    <p className="nyumba-ha-muted mb-2">
                      You have not booked any property viewings yet.
                    </p>
                    <Link to="/" className="btn btn-primary btn-sm">
                      Browse Properties
                    </Link>
                  </div>
                ) : (
                  <div className="table-responsive">
                    <table className="table nyumba-ha-table align-middle mb-0">
                      <thead>
                        <tr>
                          <th>Property</th>
                          <th>Date &amp; Time Slot</th>
                          <th>Mode</th>
                          <th>Status</th>
                          <th>Landlord Note / Link</th>
                          <th className="text-end">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {viewings.map((v) => {
                          const prop = v.property_detail;
                          const destCoords = extractPropertyCoords(prop);
                          const isVirtualTour = v.viewing_mode === "virtual";
                          const isConfirmedPhysical =
                            v.status === "confirmed" && !isVirtualTour;
                          const statusUpper = (v.status || "").toUpperCase();
                          const badgeClass =
                            v.status === "confirmed"
                              ? "bg-success text-white"
                              : v.status === "rescheduled"
                              ? "bg-warning text-dark"
                              : v.status === "cancelled"
                              ? "bg-secondary text-white"
                              : "bg-info text-dark";

                          return (
                            <tr key={v.id}>
                              <td>
                                <div className="fw-semibold">
                                  {prop?.title || "Property"}
                                </div>
                                <small className="nyumba-ha-muted">
                                  {prop?.location_detail?.display_name || ""}
                                </small>
                              </td>
                              <td>
                                <div>{v.preferred_date}</div>
                                <small className="nyumba-ha-muted">
                                  {v.preferred_time_slot}
                                </small>
                              </td>
                              <td>
                                <span
                                  className={`badge border ${
                                    isDark
                                      ? "bg-dark text-light border-secondary"
                                      : "bg-light text-dark"
                                  }`}
                                >
                                  {v.viewing_mode_display ||
                                    (isVirtualTour
                                      ? "Virtual Tour"
                                      : "Physical Visit")}
                                </span>
                              </td>
                              <td>
                                <span className={`badge ${badgeClass}`}>
                                  {statusUpper}
                                </span>
                              </td>
                              <td>
                                {v.landlord_note && (
                                  <div className="small mb-1">
                                    {v.landlord_note}
                                  </div>
                                )}
                                {v.meeting_link ? (
                                  <div className="d-flex flex-wrap gap-1">
                                    <a
                                      href={v.meeting_link}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="btn btn-sm btn-success"
                                    >
                                      Join Call
                                    </a>
                                    <button
                                      type="button"
                                      className="btn btn-sm btn-outline-secondary"
                                      onClick={() =>
                                        handleCopyMeetingLink(
                                          v.id,
                                          v.meeting_link
                                        )
                                      }
                                    >
                                      {copiedViewingId === v.id
                                        ? "Copied"
                                        : "Copy Link"}
                                    </button>
                                  </div>
                                ) : isVirtualTour && v.status === "confirmed" ? (
                                  <span className="nyumba-ha-muted small">
                                    Link pending from landlord
                                  </span>
                                ) : !v.landlord_note ? (
                                  <span className="nyumba-ha-muted small">
                                    —
                                  </span>
                                ) : null}
                              </td>
                              <td className="text-end">
                                <div className="d-inline-flex flex-wrap gap-1 justify-content-end">
                                  {isConfirmedPhysical && destCoords && (
                                    <button
                                      type="button"
                                      className="btn btn-sm btn-success"
                                      onClick={() => {
                                        setActiveNavigationViewing(v);
                                        handleShareLiveLocation();
                                      }}
                                      disabled={locating}
                                    >
                                      {locating
                                        ? "Locating You..."
                                        : "Live Navigation"}
                                    </button>
                                  )}

                                  {prop?.id && (
                                    <Link
                                      to={`/properties/${prop.id}`}
                                      className="btn btn-sm btn-outline-primary"
                                    >
                                      Details
                                    </Link>
                                  )}
                                  {destCoords && (
                                    <a
                                      href={buildGoogleMapsDirectionsUrl(
                                        destCoords,
                                        userLocation
                                      )}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="btn btn-sm btn-outline-success"
                                    >
                                      Directions
                                    </a>
                                  )}
                                  {v.status !== "cancelled" &&
                                    v.status !== "completed" && (
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-outline-danger"
                                        onClick={() => handleCancelViewing(v.id)}
                                      >
                                        Cancel
                                      </button>
                                    )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* TAB 2: SHORTLIST & INTERACTIVE MAP */}
        {activeTab === "shortlist" && (
          <div className="row g-4">
            <div className="col-12">
              <div className="card nyumba-ha-card">
                <div className="card-body">
                  <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                    <div>
                      <h5 className="card-title mb-1">
                        Shortlisted Properties Map
                      </h5>
                      <small className="nyumba-ha-muted">
                        Click any marker to inspect the property, open details,
                        or launch Google Maps directions.
                      </small>
                    </div>
                    <div className="d-flex flex-wrap align-items-center gap-2">
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        onClick={handleShareLiveLocation}
                        disabled={locating}
                      >
                        {locating
                          ? "Locating..."
                          : userLocation
                          ? "Update My Live Location"
                          : "Share My Live Location"}
                      </button>
                      {userLocation && (
                        <span className="badge bg-success text-white">
                          Live GPS Active ({userLocation[0].toFixed(4)},{" "}
                          {userLocation[1].toFixed(4)})
                        </span>
                      )}
                    </div>
                  </div>

                  {locationError && (
                    <div className="alert alert-warning py-2 small text-dark">
                      {locationError}
                    </div>
                  )}

                  {mappableShortlist.length === 0 ? (
                    <div className="p-4 nyumba-ha-subtle rounded border text-center nyumba-ha-muted">
                      None of your shortlisted properties have map coordinates
                      saved yet. Add properties with GPS coordinates to view them
                      on the map.
                    </div>
                  ) : (
                    <>
                      <div
                        className="rounded overflow-hidden border"
                        style={{ height: "380px", width: "100%" }}
                      >
                        <MapContainer
                          center={mapCenter}
                          zoom={mapZoom}
                          style={{ height: "100%", width: "100%" }}
                        >
                          <TileLayer
                            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                          />
                          <MapViewportController
                            center={mapCenter}
                            zoom={mapZoom}
                          />

                          {userLocation && (
                            <CircleMarker
                              center={userLocation}
                              radius={9}
                              pathOptions={{
                                color: "#0d6efd",
                                fillColor: "#0d6efd",
                                fillOpacity: 0.85,
                              }}
                            >
                              <Popup>
                                <strong>Your Current Location</strong>
                                <div className="small text-muted">
                                  Starting point for Google Maps directions
                                </div>
                              </Popup>
                            </CircleMarker>
                          )}

                          {mappableShortlist.map(({ item, prop, coords }) => (
                            <Marker
                              key={item.id}
                              position={coords}
                              eventHandlers={{
                                click: () => setSelectedPropertyId(prop.id),
                              }}
                            >
                              <Popup>
                                <div style={{ minWidth: "200px" }}>
                                  <div className="fw-bold mb-1">
                                    {prop.title}
                                  </div>
                                  <div className="small text-muted mb-1">
                                    {prop.location_detail?.display_name ||
                                      "Kenya"}
                                  </div>
                                  <div className="fw-semibold text-primary mb-2">
                                    {formatKes(prop.monthly_rent)} / mo
                                  </div>
                                  <div className="d-flex flex-wrap gap-1">
                                    <Link
                                      to={`/properties/${prop.id}`}
                                      className="btn btn-sm btn-primary text-white"
                                    >
                                      View Details
                                    </Link>
                                    <a
                                      href={buildGoogleMapsDirectionsUrl(
                                        coords,
                                        userLocation
                                      )}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="btn btn-sm btn-outline-success"
                                    >
                                      {userLocation
                                        ? "Navigate from Me"
                                        : "Get Directions"}
                                    </a>
                                  </div>
                                </div>
                              </Popup>
                            </Marker>
                          ))}
                        </MapContainer>
                      </div>

                      {selectedEntry && (
                        <div className="mt-3 p-3 nyumba-ha-subtle rounded border d-flex flex-wrap justify-content-between align-items-center gap-2">
                          <div>
                            <span className="badge bg-primary text-white me-2">
                              Selected on Map
                            </span>
                            <strong>{selectedEntry.prop.title}</strong>{" "}
                            <span className="nyumba-ha-muted">
                              — {selectedEntry.prop.location_detail?.display_name}{" "}
                              ({formatKes(selectedEntry.prop.monthly_rent)}/mo)
                            </span>
                          </div>
                          <div className="d-flex flex-wrap gap-2">
                            <Link
                              to={`/properties/${selectedEntry.prop.id}`}
                              className="btn btn-sm btn-primary"
                            >
                              View Details
                            </Link>
                            <a
                              href={buildGoogleMapsDirectionsUrl(
                                selectedEntry.coords,
                                userLocation
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-sm btn-success"
                            >
                              {userLocation
                                ? "Navigate from My Location"
                                : "Open in Google Maps"}
                            </a>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: SIDE-BY-SIDE COMPARE */}
        {activeTab === "compare" && (
          <div className="card nyumba-ha-card">
            <div className="card-body">
              <h5 className="card-title mb-3">
                Side-by-Side Property Comparison ({compareItems.length})
              </h5>

              {compareItems.length === 0 ? (
                <div className="text-center py-4">
                  <p className="nyumba-ha-muted mb-2">
                    No properties selected for comparison yet. Check
                    &ldquo;Select for side-by-side comparison&rdquo; on up to 4
                    shortlisted homes.
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setActiveTab("shortlist")}
                  >
                    Go to Shortlist
                  </button>
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-bordered nyumba-ha-table align-middle mb-0">
                    <thead>
                      <tr>
                        <th>Feature</th>
                        {compareItems.map((cItem) => {
                          const cProp = cItem.property_detail || {};
                          return (
                            <th key={cItem.id}>
                              {cProp.title || "Property"}
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="fw-bold">Monthly Rent</td>
                        {compareItems.map((cItem) => {
                          const cProp = cItem.property_detail || {};
                          return (
                            <td key={cItem.id}>
                              {formatKes(cProp.monthly_rent)}
                            </td>
                          );
                        })}
                      </tr>
                      <tr>
                        <td className="fw-bold">Deposit</td>
                        {compareItems.map((cItem) => {
                          const cProp = cItem.property_detail || {};
                          return (
                            <td key={cItem.id}>
                              {formatKes(cProp.deposit_amount)}
                            </td>
                          );
                        })}
                      </tr>
                      <tr>
                        <td className="fw-bold">Location</td>
                        {compareItems.map((cItem) => {
                          const cProp = cItem.property_detail || {};
                          return (
                            <td key={cItem.id}>
                              {cProp.location_detail?.display_name || "—"}
                            </td>
                          );
                        })}
                      </tr>
                      <tr>
                        <td className="fw-bold">Bedrooms / Bathrooms</td>
                        {compareItems.map((cItem) => {
                          const cProp = cItem.property_detail || {};
                          return (
                            <td key={cItem.id}>
                              {cProp.bedrooms ?? 0} Bed /{" "}
                              {cProp.bathrooms ?? 0} Bath
                            </td>
                          );
                        })}
                      </tr>
                      <tr>
                        <td className="fw-bold">Amenities</td>
                        {compareItems.map((cItem) => {
                          const cProp = cItem.property_detail || {};
                          const amenities = Array.isArray(cProp.amenities)
                            ? cProp.amenities
                            : [];
                          return (
                            <td key={cItem.id}>
                              {amenities.length > 0
                                ? amenities.join(", ")
                                : "—"}
                            </td>
                          );
                        })}
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: APPLICATIONS */}
        {activeTab === "applications" && (
          <div className="card nyumba-ha-card">
            <div className="card-body">
              <h5 className="card-title mb-3">
                Rental Applications ({applications.length})
              </h5>

              {loading ? (
                <p className="nyumba-ha-muted">Loading applications...</p>
              ) : applications.length === 0 ? (
                <div className="text-center py-4">
                  <p className="nyumba-ha-muted mb-2">
                    You have not submitted any rental applications yet.
                  </p>
                  <Link to="/" className="btn btn-primary btn-sm">
                    Browse Available Properties
                  </Link>
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table nyumba-ha-table align-middle mb-0">
                    <thead>
                      <tr>
                        <th>Property</th>
                        <th>Status</th>
                        <th>Submitted</th>
                        <th>Notes</th>
                        <th className="text-end">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {applications.map((app) => {
                        const propTitle =
                          app.property_detail?.title ||
                          app.property_title ||
                          `Property #${app.property}`;
                        const statusText = (app.status || "pending").toUpperCase();
                        const isApproved =
                          app.status === "approved" ||
                          app.status === "accepted";

                        return (
                          <tr key={app.id}>
                            <td className="fw-semibold">{propTitle}</td>
                            <td>
                              <span
                                className={`badge ${
                                  isApproved
                                    ? "bg-success text-white"
                                    : app.status === "rejected" ||
                                      app.status === "declined"
                                    ? "bg-danger text-white"
                                    : "bg-secondary text-white"
                                }`}
                              >
                                {statusText}
                              </span>
                            </td>
                            <td>
                              <small className="nyumba-ha-muted">
                                {app.created_at
                                  ? new Date(app.created_at).toLocaleDateString()
                                  : "—"}
                              </small>
                            </td>
                            <td>
                              <small className="nyumba-ha-muted">
                                {app.notes || app.message || "—"}
                              </small>
                            </td>
                            <td className="text-end">
                              {isApproved ? (
                                <Link
                                  to={`/move-in-payment/${app.id}`}
                                  state={{ application: app }}
                                  className="btn btn-sm btn-success"
                                >
                                  Move In
                                </Link>
                              ) : (
                                <span className="nyumba-ha-muted small">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}