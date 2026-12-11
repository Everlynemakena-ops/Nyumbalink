import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import apiClient, { extractErrorMessage } from "../api";
import { useAuth } from "../AuthContext.jsx";
import { useTheme } from "./Theme.jsx";
import PropertyNavigationMap, {
  buildGoogleMapsDirectionsUrl,
  extractPropertyCoords,
} from "../components/PropertyNavigationMap";

function getComparedProperty(entry) {
  if (!entry || typeof entry !== "object") return {};
  return entry.property_detail || entry.property || entry;
}

export default function SavedPropertiesPage() {
  const { isAuthenticated, isHouseHunter } = useAuth();
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const [shortlist, setShortlist] = useState([]);
  const [comparisonItems, setComparisonItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [activeMapProperty, setActiveMapProperty] = useState(null);
  const [userLocation, setUserLocation] = useState(null);

  const loadShortlistAndCompare = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [listRes, compareRes] = await Promise.all([
        apiClient.get("/shortlist/"),
        apiClient.get("/shortlist/compare/"),
      ]);

      const rawList = Array.isArray(listRes.data)
        ? listRes.data
        : listRes.data?.results || [];
      setShortlist(rawList);

      const rawCompare = Array.isArray(compareRes.data)
        ? compareRes.data
        : compareRes.data?.items || compareRes.data?.results || [];
      setComparisonItems(rawCompare);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load shortlist."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated && isHouseHunter) {
      loadShortlistAndCompare();
    } else {
      setLoading(false);
    }
  }, [isAuthenticated, isHouseHunter, loadShortlistAndCompare]);

  const handleToggleCompare = async (item) => {
    setError("");
    setFeedback("");
    const nextSelected = !item.is_selected_for_compare;
    if (nextSelected && comparisonItems.length >= 4) {
      setError("You can compare up to 4 properties side-by-side at a time.");
      return;
    }
    try {
      await apiClient.patch(`/shortlist/${item.id}/`, {
        is_selected_for_compare: nextSelected,
      });
      await loadShortlistAndCompare();
      setFeedback("Updated comparison selection.");
    } catch (err) {
      setError(extractErrorMessage(err, "Could not update comparison selection."));
    }
  };

  const handleRemoveItem = async (itemId) => {
    setError("");
    setFeedback("");
    try {
      await apiClient.delete(`/shortlist/${itemId}/`);
      await loadShortlistAndCompare();
      setFeedback("Removed from shortlist.");
    } catch (err) {
      setError(extractErrorMessage(err, "Could not remove shortlisted item."));
    }
  };

  const pageClass = `nyumba-saved-page py-4 ${
    isDark ? "nyumba-saved--dark" : "nyumba-saved--light"
  }`;

  const themeStyles = (
    <style>{`
      .nyumba-saved-page {
        --nyumba-burgundy: #7a1c31;
        --nyumba-burgundy-dark: #5c1324;
        --nyumba-burgundy-light: #992640;
        --nyumba-burgundy-rgb: 122, 28, 49;
        min-height: 100%;
        background-color: var(--page-bg);
        color: var(--nyumba-text);
      }
      .nyumba-saved--light {
        --page-bg: #fffdfd;
        --surface-card: #ffffff;
        --surface-subtle: #fbf9fa;
        --surface-thead: #f8f9fa;
        --border-subtle: rgba(122, 28, 49, 0.16);
        --border-input: #d6c8cc;
        --nyumba-text: #0f172a;
        --nyumba-text-soft: #334155;
        --chip-bg: rgba(122, 28, 49, 0.07);
        --chip-border: rgba(122, 28, 49, 0.2);
        --btn-hover-bg: rgba(122, 28, 49, 0.06);
        --accent-icon: #7a1c31;
      }
      .nyumba-saved--dark {
        --page-bg: #111114;
        --surface-card: #18181b;
        --surface-subtle: #222226;
        --surface-thead: #222226;
        --border-subtle: #33333a;
        --border-input: #475569;
        --nyumba-text: #f8fafc;
        --nyumba-text-soft: #cbd5e1;
        --chip-bg: rgba(253, 164, 175, 0.12);
        --chip-border: rgba(253, 164, 175, 0.32);
        --btn-hover-bg: rgba(253, 164, 175, 0.12);
        --accent-icon: #fda4af;
      }
      .nyumba-saved-page h1,
      .nyumba-saved-page h2,
      .nyumba-saved-page h3,
      .nyumba-saved-page h4,
      .nyumba-saved-page h5,
      .nyumba-saved-page h6,
      .nyumba-saved-page p,
      .nyumba-saved-page label,
      .nyumba-saved-page span:not(.badge):not(.nyumba-toast-text):not(.nyumba-toast-close),
      .nyumba-saved-page td,
      .nyumba-saved-page th,
      .nyumba-saved-page strong {
        color: var(--nyumba-text);
      }
      .nyumba-subcopy {
        color: var(--nyumba-text-soft) !important;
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
      .nyumba-toast-success .nyumba-toast-text,
      .nyumba-toast-success .nyumba-toast-close {
        color: #064e3b !important;
      }
      .nyumba-toast-error .nyumba-toast-text,
      .nyumba-toast-error .nyumba-toast-close {
        color: #7f1d1d !important;
      }
      .nyumba-toast-text {
        font-weight: 700;
        font-size: 0.9rem;
        line-height: 1.4;
      }
      .nyumba-toast-close {
        background: transparent !important;
        border: none !important;
        font-weight: 800;
        font-size: 1.1rem;
        line-height: 1;
        padding: 0 0.25rem;
        cursor: pointer;
      }
      .nyumba-card {
        background: var(--surface-card) !important;
        border-radius: 1.15rem;
        border: 1px solid var(--border-subtle) !important;
        box-shadow: 0 14px 32px -16px rgba(0, 0, 0, 0.28);
        position: relative;
        overflow: hidden;
        color: var(--nyumba-text) !important;
      }
      .nyumba-card::before {
        content: "";
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 3.5px;
        background: linear-gradient(90deg, var(--nyumba-burgundy), var(--nyumba-burgundy-light));
      }
      .nyumba-primary-btn {
        background: linear-gradient(135deg, var(--nyumba-burgundy) 0%, var(--nyumba-burgundy-dark) 100%);
        border: none;
        color: #ffffff !important;
        border-radius: 0.7rem;
        font-weight: 600;
        transition: transform 0.15s ease, filter 0.15s ease;
      }
      .nyumba-primary-btn span {
        color: #ffffff !important;
      }
      .nyumba-primary-btn:hover:not(:disabled) {
        filter: brightness(1.07);
        transform: translateY(-1px);
      }
      .nyumba-outline-btn {
        background-color: var(--surface-subtle) !important;
        border: 1.5px solid var(--border-input) !important;
        color: var(--nyumba-text) !important;
        border-radius: 0.7rem;
        font-weight: 600;
        transition: all 0.15s ease;
      }
      .nyumba-outline-btn:hover:not(:disabled) {
        border-color: var(--nyumba-burgundy) !important;
        background-color: var(--btn-hover-bg) !important;
        color: var(--nyumba-text) !important;
      }
      .nyumba-amenity-chip {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
        padding: 0.25rem 0.6rem;
        border-radius: 999px;
        background-color: var(--chip-bg);
        border: 1px solid var(--chip-border);
        color: var(--nyumba-text) !important;
        font-size: 0.75rem;
        font-weight: 600;
      }
      .nyumba-table {
        color: var(--nyumba-text) !important;
        border-color: var(--border-subtle) !important;
      }
      .nyumba-table thead th {
        background-color: var(--surface-thead) !important;
        color: var(--nyumba-text) !important;
        border-color: var(--border-subtle) !important;
      }
      .nyumba-table tbody td {
        background-color: var(--surface-card) !important;
        color: var(--nyumba-text) !important;
        border-color: var(--border-subtle) !important;
      }
      .nyumba-modal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.65);
        z-index: 1050;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1rem;
      }
      .nyumba-modal-dialog {
        width: 100%;
        max-width: 820px;
        max-height: 90vh;
        overflow-y: auto;
        background: var(--surface-card) !important;
        color: var(--nyumba-text) !important;
        border: 1px solid var(--border-subtle);
        border-radius: 1.15rem;
        padding: 1.5rem;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.4);
      }
      .nyumba-modal-dialog h1,
      .nyumba-modal-dialog h2,
      .nyumba-modal-dialog h3,
      .nyumba-modal-dialog h4,
      .nyumba-modal-dialog h5,
      .nyumba-modal-dialog h6,
      .nyumba-modal-dialog p,
      .nyumba-modal-dialog div:not(.nyumba-subcopy),
      .nyumba-modal-dialog span:not(.badge),
      .nyumba-modal-dialog label {
        color: var(--nyumba-text);
      }
    `}</style>
  );

  const popupStack = (feedback || error) && (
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
  );

  if (loading) {
    return (
      <div className={pageClass}>
        {themeStyles}
        {popupStack}
        <div className="container py-5 text-center">
          <div
            className="spinner-border"
            style={{ color: isDark ? "#fda4af" : "#7a1c31" }}
            role="status"
          />
          <p className="fw-semibold mt-2 mb-0">Loading shortlisted properties...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !isHouseHunter) {
    return (
      <div className={pageClass}>
        {themeStyles}
        {popupStack}
        <div className="container">
          <div className="card nyumba-card p-4">
            <h4 className="fw-bold mb-2">House Hunter Shortlist</h4>
            <p className="nyumba-subcopy mb-3">
              Sign in as a house hunter to view saved properties, preview
              locations, and compare rentals.
            </p>
            <div>
              <Link to="/login" className="btn nyumba-primary-btn">
                <span>Login as House Hunter</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={pageClass}>
      {themeStyles}
      {popupStack}
      <div className="container">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
          <div>
            <h1 className="h3 fw-bold mb-1">Saved Shortlist &amp; Map Preview</h1>
            <p className="small nyumba-subcopy mb-0">
              Preview locations, check nearby amenities, get directions, or
              compare shortlisted homes.
            </p>
          </div>
          <div className="d-flex gap-2">
            <Link to="/" className="btn nyumba-outline-btn btn-sm">
              Explore More Homes
            </Link>
            <Link to="/hunter-activity" className="btn nyumba-outline-btn btn-sm">
              Viewings &amp; Applications
            </Link>
          </div>
        </div>

        {shortlist.length === 0 ? (
          <div className="card nyumba-card p-4 text-center">
            <p className="nyumba-subcopy mb-3">
              You have no shortlisted properties yet.
            </p>
            <div>
              <Link to="/" className="btn nyumba-primary-btn btn-sm">
                <span>Browse Available Properties</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="row g-4 mb-5">
            {shortlist.map((item) => {
              const prop = item.property_detail || item.property || {};
              const coords = extractPropertyCoords(prop);
              const primaryImage =
                prop.images?.find((img) => img.is_primary)?.image_url ||
                prop.images?.find((img) => img.is_primary)?.image ||
                prop.images?.[0]?.image_url ||
                prop.images?.[0]?.image ||
                prop.primary_image ||
                null;
              const locText =
                prop.location_detail?.display_name ||
                [
                  prop.location_detail?.estate_or_area,
                  prop.location_detail?.town_or_subcounty,
                  prop.location_detail?.county,
                ]
                  .filter(Boolean)
                  .join(", ") ||
                "Location not specified";

              return (
                <div className="col-md-6 col-lg-4" key={item.id}>
                  <div className="card nyumba-card h-100">
                    {primaryImage && (
                      <img
                        src={primaryImage}
                        alt={prop.title || "Property"}
                        className="card-img-top"
                        style={{ height: "155px", objectFit: "cover" }}
                      />
                    )}
                    <div className="card-body p-3 d-flex flex-column">
                      <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
                        <h5 className="fw-bold mb-0">
                          {prop.title || "Property"}
                        </h5>
                        <span
                          className={`badge border ${
                            isDark
                              ? "bg-dark text-light border-secondary"
                              : "bg-light text-dark"
                          }`}
                        >
                          KES {Number(prop.monthly_rent || 0).toLocaleString()}
                          /mo
                        </span>
                      </div>
                      <p className="small nyumba-subcopy mb-2">{locText}</p>
                      <p className="small mb-2">
                        <strong>{prop.bedrooms ?? 0}</strong> Bed &bull;{" "}
                        <strong>{prop.bathrooms ?? 0}</strong> Bath
                      </p>

                      {/* Compact Map Preview on Every Shortlisted Property Card */}
                      <div className="mb-3">
                        <PropertyNavigationMap
                          property={prop}
                          height="165px"
                          compact
                          externalUserCoords={userLocation}
                          onUserCoordsChange={setUserLocation}
                        />
                      </div>

                      {Array.isArray(prop.amenities) &&
                        prop.amenities.length > 0 && (
                          <div className="d-flex flex-wrap gap-1 mb-3">
                            {prop.amenities.slice(0, 3).map((am, idx) => (
                              <span key={idx} className="nyumba-amenity-chip">
                                {am}
                              </span>
                            ))}
                          </div>
                        )}

                      {/* Compare Selection Checkbox */}
                      <div className="form-check mb-3">
                        <input
                          className="form-check-input"
                          type="checkbox"
                          id={`compare-check-${item.id}`}
                          checked={Boolean(item.is_selected_for_compare)}
                          onChange={() => handleToggleCompare(item)}
                        />
                        <label
                          className="form-check-label small fw-semibold"
                          htmlFor={`compare-check-${item.id}`}
                        >
                          Select for comparison
                        </label>
                      </div>

                      <div className="mt-auto d-flex flex-wrap gap-2">
                        <button
                          type="button"
                          className="btn btn-sm nyumba-primary-btn"
                          onClick={() => setActiveMapProperty(prop)}
                        >
                          <span>View Map &amp; Directions</span>
                        </button>

                        {coords && (
                          <a
                            href={buildGoogleMapsDirectionsUrl(
                              coords,
                              userLocation
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-sm nyumba-outline-btn text-decoration-none"
                          >
                            Directions
                          </a>
                        )}

                        {prop.id && (
                          <Link
                            to={`/properties/${prop.id}`}
                            className="btn btn-sm nyumba-outline-btn"
                          >
                            Details
                          </Link>
                        )}

                        {/* Remove from Shortlist */}
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger ms-auto"
                          onClick={() => handleRemoveItem(item.id)}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Side-by-Side Comparison Section */}
        {comparisonItems.length > 0 && (
          <div className="card nyumba-card">
            <div className="card-body p-4">
              <h4 className="fw-bold mb-3">
                Side-by-Side Comparison ({comparisonItems.length})
              </h4>
              <div className="table-responsive">
                <table className="table table-bordered nyumba-table align-middle mb-0">
                  <thead>
                    <tr>
                      <th>Feature</th>
                      {comparisonItems.map((cItem, idx) => {
                        const cProp = getComparedProperty(cItem);
                        return (
                          <th key={cItem.id || cProp.id || idx}>
                            {cProp.title || "Property"}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="fw-bold">Monthly Rent</td>
                      {comparisonItems.map((cItem, idx) => {
                        const cProp = getComparedProperty(cItem);
                        return (
                          <td key={cItem.id || cProp.id || idx}>
                            KES{" "}
                            {Number(cProp.monthly_rent || 0).toLocaleString()}
                          </td>
                        );
                      })}
                    </tr>
                    <tr>
                      <td className="fw-bold">Deposit</td>
                      {comparisonItems.map((cItem, idx) => {
                        const cProp = getComparedProperty(cItem);
                        return (
                          <td key={cItem.id || cProp.id || idx}>
                            KES{" "}
                            {Number(cProp.deposit_amount || 0).toLocaleString()}
                          </td>
                        );
                      })}
                    </tr>
                    <tr>
                      <td className="fw-bold">Location</td>
                      {comparisonItems.map((cItem, idx) => {
                        const cProp = getComparedProperty(cItem);
                        const cLoc =
                          cProp.location_detail?.display_name ||
                          [
                            cProp.location_detail?.estate_or_area,
                            cProp.location_detail?.town_or_subcounty,
                            cProp.location_detail?.county,
                          ]
                            .filter(Boolean)
                            .join(", ") ||
                          "—";
                        return <td key={cItem.id || cProp.id || idx}>{cLoc}</td>;
                      })}
                    </tr>
                    <tr>
                      <td className="fw-bold">Bedrooms / Bathrooms</td>
                      {comparisonItems.map((cItem, idx) => {
                        const cProp = getComparedProperty(cItem);
                        return (
                          <td key={cItem.id || cProp.id || idx}>
                            {cProp.bedrooms ?? 0} Bed /{" "}
                            {cProp.bathrooms ?? 0} Bath
                          </td>
                        );
                      })}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Full Map & Directions Modal for a Shortlisted Property */}
        {activeMapProperty && (
          <div
            className="nyumba-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Property Map and Directions"
            onClick={() => setActiveMapProperty(null)}
          >
            <div
              className="nyumba-modal-dialog"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="d-flex justify-content-between align-items-start gap-2 mb-3">
                <div>
                  <h5 className="fw-bold mb-1">
                    {activeMapProperty.title} — Map &amp; Directions
                  </h5>
                  <div className="small nyumba-subcopy">
                    {activeMapProperty.location_detail?.display_name || ""}
                  </div>
                </div>
                <button
                  type="button"
                  className={`btn-close ${isDark ? "btn-close-white" : ""}`}
                  aria-label="Close modal"
                  onClick={() => setActiveMapProperty(null)}
                />
              </div>

              <PropertyNavigationMap
                property={activeMapProperty}
                height="360px"
                externalUserCoords={userLocation}
                onUserCoordsChange={setUserLocation}
              />

              <div className="mt-3 d-flex justify-content-end gap-2">
                {activeMapProperty.id && (
                  <Link
                    to={`/properties/${activeMapProperty.id}`}
                    className="btn btn-sm nyumba-outline-btn"
                    onClick={() => setActiveMapProperty(null)}
                  >
                    Open Full Details
                  </Link>
                )}
                <button
                  type="button"
                  className="btn btn-sm nyumba-primary-btn"
                  onClick={() => setActiveMapProperty(null)}
                >
                  <span>Close</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}