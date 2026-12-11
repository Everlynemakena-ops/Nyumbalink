import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import apiClient, { extractErrorMessage } from "../api";
import { useAuth } from "../AuthContext.jsx";
import { useTheme } from "./Theme.jsx";

const COMMON_AMENITIES = ["Water", "Parking", "Security", "Wi-Fi", "Balcony"];

const PROPERTY_TYPE_OPTIONS = [
  { value: "", label: "Any" },
  { value: "bedsitter", label: "Bedsitter" },
  { value: "studio", label: "Studio" },
  { value: "1br", label: "1 Bedroom" },
  { value: "2br", label: "2 Bedrooms" },
  { value: "3br_plus", label: "3+ Bedrooms" },
  { value: "maisonette", label: "Maisonette" },
];

const ALLOWED_TYPES = new Set(
  PROPERTY_TYPE_OPTIONS.map((opt) => opt.value).filter(Boolean)
);

function normalizePreferenceType(raw) {
  if (!raw || raw === "any") return "";
  const val = String(raw).trim().toLowerCase();
  if (ALLOWED_TYPES.has(val)) return val;
  if (val === "one_bedroom" || val === "1_bedroom") return "1br";
  if (val === "two_bedroom" || val === "two_bedrooms" || val === "2_bedroom")
    return "2br";
  if (val === "three_bedroom" || val === "three_bedrooms" || val === "3_bedroom")
    return "3br_plus";
  return "";
}

async function fetchMatchesWithFallback() {
  try {
    const res = await apiClient.get("/properties/matches/");
    return Array.isArray(res.data) ? res.data : res.data?.results || [];
  } catch (err) {
    if (err?.response?.status === 404) {
      const fallbackRes = await apiClient.get("/properties/");
      return Array.isArray(fallbackRes.data)
        ? fallbackRes.data
        : fallbackRes.data?.results || [];
    }
    throw err;
  }
}

export default function SmartMatchesPage() {
  const { isAuthenticated, isHouseHunter } = useAuth();
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  const [prefs, setPrefs] = useState({
    min_budget: "",
    max_budget: "",
    preferred_property_type: "",
    min_bedrooms: "",
    required_amenities: [],
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [prefResult, matchResult] = await Promise.allSettled([
        apiClient.get("/preferences/"),
        fetchMatchesWithFallback(),
      ]);

      if (prefResult.status === "fulfilled") {
        const prefData = prefResult.value.data || {};
        setPrefs({
          min_budget: prefData.min_budget ?? "",
          max_budget: prefData.max_budget ?? "",
          preferred_property_type: normalizePreferenceType(
            prefData.preferred_property_type
          ),
          min_bedrooms: prefData.min_bedrooms ?? "",
          required_amenities: Array.isArray(prefData.required_amenities)
            ? prefData.required_amenities
            : [],
        });
      }

      if (matchResult.status === "fulfilled") {
        setMatches(matchResult.value);
      } else {
        setError(
          extractErrorMessage(
            matchResult.reason,
            "Failed to load smart matches."
          )
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated && isHouseHunter) {
      loadData();
    } else {
      setLoading(false);
    }
  }, [isAuthenticated, isHouseHunter, loadData]);

  const toggleAmenity = (amenity) => {
    setPrefs((prev) => ({
      ...prev,
      required_amenities: prev.required_amenities.includes(amenity)
        ? prev.required_amenities.filter((a) => a !== amenity)
        : [...prev.required_amenities, amenity],
    }));
  };

  const handleSavePreferences = async (e) => {
    e.preventDefault();
    setSavingPrefs(true);
    setError("");
    setFeedback("");

    try {
      const payload = {
        preferred_property_type: prefs.preferred_property_type || "any",
        required_amenities: prefs.required_amenities,
        min_budget: prefs.min_budget === "" ? null : Number(prefs.min_budget),
        max_budget: prefs.max_budget === "" ? null : Number(prefs.max_budget),
        min_bedrooms:
          prefs.min_bedrooms === "" ? 0 : Number(prefs.min_bedrooms),
      };

      await apiClient.patch("/preferences/", payload);
      const matchList = await fetchMatchesWithFallback();
      setMatches(matchList);
      setFeedback("Preferences saved and smart matches updated.");
    } catch (err) {
      setError(extractErrorMessage(err, "Could not save preferences."));
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleShortlist = async (propertyId) => {
    setError("");
    setFeedback("");
    try {
      await apiClient.post("/shortlist/", {
        property: propertyId,
        is_selected_for_compare: false,
      });
      setFeedback("Property added to your shortlist.");
    } catch (err) {
      setError(extractErrorMessage(err, "Could not shortlist property."));
    }
  };

  const pageClass = `nyumba-matches-page py-3 py-lg-4 ${
    isDark ? "nyumba-matches--dark" : "nyumba-matches--light"
  }`;

  const themeStyles = (
    <style>{`
      .nyumba-matches-page {
        --nyumba-burgundy: #7a1c31;
        --nyumba-burgundy-dark: #5c1324;
        --nyumba-burgundy-light: #992640;
        --nyumba-burgundy-rgb: 122, 28, 49;
        min-height: 100%;
        background-color: var(--page-bg);
        color: var(--nyumba-text);
      }
      .nyumba-matches--light {
        --page-bg: #fffdfd;
        --surface-card: #ffffff;
        --surface-subtle: #fbf9fa;
        --border-subtle: rgba(122, 28, 49, 0.16);
        --border-input: #d6c8cc;
        --nyumba-text: #0f172a;
        --nyumba-text-soft: #334155;
        --placeholder-color: #475569;
        --pill-bg: #ffffff;
        --pill-selected-bg: rgba(122, 28, 49, 0.14);
        --pill-selected-border: #7a1c31;
        --badge-bg: rgba(122, 28, 49, 0.09);
        --badge-border: rgba(122, 28, 49, 0.24);
        --accent-icon: #7a1c31;
      }
      .nyumba-matches--dark {
        --page-bg: #111114;
        --surface-card: #18181b;
        --surface-subtle: #222226;
        --border-subtle: #33333a;
        --border-input: #475569;
        --nyumba-text: #f8fafc;
        --nyumba-text-soft: #cbd5e1;
        --placeholder-color: #94a3b8;
        --pill-bg: #18181b;
        --pill-selected-bg: rgba(253, 164, 175, 0.2);
        --pill-selected-border: #fda4af;
        --badge-bg: rgba(253, 164, 175, 0.14);
        --badge-border: rgba(253, 164, 175, 0.35);
        --accent-icon: #fda4af;
      }
      .nyumba-matches-page h1,
      .nyumba-matches-page h2,
      .nyumba-matches-page h3,
      .nyumba-matches-page h4,
      .nyumba-matches-page h5,
      .nyumba-matches-page p,
      .nyumba-matches-page label,
      .nyumba-matches-page span:not(.badge),
      .nyumba-matches-page select,
      .nyumba-matches-page option {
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
      .nyumba-section-eyebrow {
        display: inline-flex;
        align-items: center;
        gap: 0.45rem;
        padding: 0.28rem 0.72rem;
        border-radius: 999px;
        background-color: var(--badge-bg);
        border: 1px solid var(--badge-border);
        font-size: 0.7rem;
        font-weight: 800;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--nyumba-text) !important;
      }
      .nyumba-eyebrow-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background-color: var(--accent-icon);
      }
      .nyumba-count-pill {
        background-color: var(--pill-bg) !important;
        border: 1px solid var(--border-subtle) !important;
        color: var(--nyumba-text) !important;
      }
      .nyumba-panel-card {
        background: var(--surface-card) !important;
        border-radius: 1.15rem;
        border: 1px solid var(--border-subtle) !important;
        box-shadow: 0 14px 32px -16px rgba(0, 0, 0, 0.28);
        position: relative;
        overflow: hidden;
        color: var(--nyumba-text) !important;
      }
      .nyumba-panel-card::before {
        content: "";
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 3.5px;
        background: linear-gradient(90deg, var(--nyumba-burgundy), var(--nyumba-burgundy-light));
      }
      .nyumba-input,
      .nyumba-select {
        border-radius: 0.65rem;
        border-color: var(--border-input) !important;
        background-color: var(--surface-subtle) !important;
        color: var(--nyumba-text) !important;
        font-size: 0.875rem;
        padding: 0.48rem 0.72rem;
        transition: all 0.16s ease;
      }
      .nyumba-input::placeholder {
        color: var(--placeholder-color);
        opacity: 0.9;
      }
      .nyumba-input:focus,
      .nyumba-select:focus {
        background-color: var(--surface-card) !important;
        color: var(--nyumba-text) !important;
        border-color: var(--pill-selected-border) !important;
        box-shadow: 0 0 0 0.2rem rgba(var(--nyumba-burgundy-rgb), 0.18);
      }
      .nyumba-chip {
        border-radius: 999px;
        padding: 0.28rem 0.72rem;
        font-size: 0.78rem;
        font-weight: 600;
        border: 1.5px solid var(--border-input) !important;
        background-color: var(--surface-subtle) !important;
        color: var(--nyumba-text) !important;
        transition: all 0.15s ease;
      }
      .nyumba-chip:hover {
        border-color: var(--pill-selected-border) !important;
        background-color: var(--pill-selected-bg) !important;
        color: var(--nyumba-text) !important;
      }
      .nyumba-chip.is-selected {
        background: var(--pill-selected-bg) !important;
        border-color: var(--pill-selected-border) !important;
        color: var(--nyumba-text) !important;
        font-weight: 700;
      }
      .nyumba-primary-btn {
        background: linear-gradient(135deg, var(--nyumba-burgundy) 0%, var(--nyumba-burgundy-dark) 100%);
        border: none;
        color: #ffffff !important;
        border-radius: 0.7rem;
        font-weight: 600;
        padding: 0.56rem 1.05rem;
        box-shadow: 0 10px 20px -8px rgba(var(--nyumba-burgundy-rgb), 0.6);
        transition: transform 0.15s ease, filter 0.15s ease, box-shadow 0.15s ease;
      }
      .nyumba-primary-btn span {
        color: #ffffff !important;
      }
      .nyumba-primary-btn:hover:not(:disabled) {
        filter: brightness(1.07);
        transform: translateY(-1px);
      }
      .nyumba-primary-btn:disabled {
        opacity: 0.72;
      }
      .nyumba-outline-btn {
        background-color: var(--surface-subtle) !important;
        border: 1.5px solid var(--border-input) !important;
        color: var(--nyumba-text) !important;
        border-radius: 0.7rem;
        font-weight: 600;
        padding: 0.42rem 0.85rem;
        transition: all 0.15s ease;
      }
      .nyumba-outline-btn:hover {
        border-color: var(--pill-selected-border) !important;
        background-color: var(--pill-selected-bg) !important;
        color: var(--nyumba-text) !important;
      }
      .nyumba-match-card {
        background: var(--surface-card) !important;
        border-radius: 1.1rem;
        border: 1px solid var(--border-subtle) !important;
        box-shadow: 0 12px 28px -16px rgba(0, 0, 0, 0.25);
        transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
        overflow: hidden;
        color: var(--nyumba-text) !important;
      }
      .nyumba-match-card:hover {
        transform: translateY(-3px);
        border-color: var(--pill-selected-border) !important;
      }
      .nyumba-type-badge {
        display: inline-block;
        padding: 0.25rem 0.65rem;
        border-radius: 999px;
        background-color: var(--badge-bg);
        border: 1px solid var(--badge-border);
        color: var(--nyumba-text) !important;
        font-size: 0.68rem;
        font-weight: 800;
        letter-spacing: 0.05em;
        text-transform: uppercase;
      }
      .nyumba-score-badge {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
        padding: 0.25rem 0.68rem;
        border-radius: 999px;
        background-color: var(--pill-selected-bg);
        border: 1.5px solid var(--pill-selected-border);
        color: var(--nyumba-text) !important;
        font-size: 0.72rem;
        font-weight: 800;
      }
      .nyumba-rent-pill {
        display: inline-block;
        padding: 0.28rem 0.68rem;
        border-radius: 0.55rem;
        background-color: var(--badge-bg);
        color: var(--nyumba-text) !important;
        font-weight: 800;
        font-size: 0.92rem;
      }
      .nyumba-spinner {
        color: var(--accent-icon) !important;
      }
      .nyumba-divider {
        border-color: var(--border-subtle) !important;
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

  if (!isAuthenticated || !isHouseHunter) {
    return (
      <div className={pageClass}>
        {themeStyles}
        {popupStack}
        <div className="container py-5">
          <div className="row justify-content-center">
            <div className="col-md-7 col-lg-5">
              <div className="card nyumba-panel-card">
                <div className="card-body p-4 p-sm-5 text-center">
                  <h4 className="fw-bold mb-2">House Hunter Account Required</h4>
                  <p
                    className="small nyumba-subcopy mb-4"
                    style={{ lineHeight: 1.6 }}
                  >
                    Sign in with a house hunter account to save housing
                    preferences and view smart matches.
                  </p>
                  <Link to="/login" className="btn nyumba-primary-btn px-4">
                    <span>Go to Login</span>
                  </Link>
                </div>
              </div>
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
        <div className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-2 mb-3">
          <div>
            <span className="nyumba-section-eyebrow mb-1">
              <span className="nyumba-eyebrow-dot" aria-hidden="true" />
              <span>Personalized Ranking</span>
            </span>
            <h1 className="h3 fw-bold mb-0">Smart Property Matches</h1>
          </div>

          {!loading && (
            <div className="nyumba-count-pill d-inline-flex align-items-center gap-2 px-3 py-1.5 rounded-pill align-self-start align-self-sm-auto">
              <span className="nyumba-eyebrow-dot" aria-hidden="true" />
              <span className="small fw-bold">
                {matches.length} {matches.length === 1 ? "Match" : "Matches"}
              </span>
            </div>
          )}
        </div>

        <div className="card nyumba-panel-card mb-4">
          <div className="card-body p-3 p-md-4">
            <form onSubmit={handleSavePreferences}>
              <div className="row g-2 g-md-3 align-items-end">
                <div className="col-6 col-md-3 col-lg-2">
                  <label
                    htmlFor="min_budget"
                    className="form-label small fw-bold mb-1"
                  >
                    Min Budget (KES)
                  </label>
                  <input
                    id="min_budget"
                    type="number"
                    min="0"
                    placeholder="15,000"
                    className="form-control nyumba-input"
                    value={prefs.min_budget}
                    onChange={(e) =>
                      setPrefs((prev) => ({
                        ...prev,
                        min_budget: e.target.value,
                      }))
                    }
                  />
                </div>

                <div className="col-6 col-md-3 col-lg-2">
                  <label
                    htmlFor="max_budget"
                    className="form-label small fw-bold mb-1"
                  >
                    Max Budget (KES)
                  </label>
                  <input
                    id="max_budget"
                    type="number"
                    min="0"
                    placeholder="50,000"
                    className="form-control nyumba-input"
                    value={prefs.max_budget}
                    onChange={(e) =>
                      setPrefs((prev) => ({
                        ...prev,
                        max_budget: e.target.value,
                      }))
                    }
                  />
                </div>

                <div className="col-6 col-md-3 col-lg-2">
                  <label
                    htmlFor="preferred_property_type"
                    className="form-label small fw-bold mb-1"
                  >
                    Property Type
                  </label>
                  <select
                    id="preferred_property_type"
                    className="form-select nyumba-select"
                    value={prefs.preferred_property_type}
                    onChange={(e) =>
                      setPrefs((prev) => ({
                        ...prev,
                        preferred_property_type: e.target.value,
                      }))
                    }
                  >
                    {PROPERTY_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value || "any"} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-6 col-md-3 col-lg-2">
                  <label
                    htmlFor="min_bedrooms"
                    className="form-label small fw-bold mb-1"
                  >
                    Min Bedrooms
                  </label>
                  <input
                    id="min_bedrooms"
                    type="number"
                    min="0"
                    placeholder="0"
                    className="form-control nyumba-input"
                    value={prefs.min_bedrooms}
                    onChange={(e) =>
                      setPrefs((prev) => ({
                        ...prev,
                        min_bedrooms: e.target.value,
                      }))
                    }
                  />
                </div>

                <div className="col-12 col-lg-4">
                  <button
                    type="submit"
                    className="btn nyumba-primary-btn w-100"
                    disabled={savingPrefs}
                  >
                    {savingPrefs ? (
                      <span className="d-inline-flex align-items-center justify-content-center gap-2">
                        <span
                          className="spinner-border spinner-border-sm"
                          role="status"
                          aria-hidden="true"
                        />
                        <span>Saving...</span>
                      </span>
                    ) : (
                      <span>Save &amp; Refresh Matches</span>
                    )}
                  </button>
                </div>
              </div>

              <div className="d-flex flex-wrap align-items-center gap-2 mt-3 pt-3 border-top nyumba-divider">
                <span className="small fw-bold me-1">Amenities:</span>
                {COMMON_AMENITIES.map((amenity) => {
                  const active = prefs.required_amenities.includes(amenity);
                  return (
                    <button
                      key={amenity}
                      type="button"
                      className={`btn nyumba-chip ${
                        active ? "is-selected" : ""
                      }`}
                      onClick={() => toggleAmenity(amenity)}
                    >
                      {active ? `✓ ${amenity}` : amenity}
                    </button>
                  );
                })}
              </div>
            </form>
          </div>
        </div>

        {loading ? (
          <div className="card nyumba-panel-card">
            <div className="card-body text-center py-5">
              <div className="spinner-border nyumba-spinner" role="status" />
              <p className="fw-semibold mt-3 mb-0">
                Calculating smart matches...
              </p>
            </div>
          </div>
        ) : matches.length === 0 ? (
          <div className="card nyumba-panel-card">
            <div className="card-body text-center py-5 px-4">
              <h5 className="fw-bold mb-2">No smart matches yet</h5>
              <p
                className="small nyumba-subcopy mx-auto mb-0"
                style={{ maxWidth: "420px" }}
              >
                Adjust your filters above or explore all listings to see
                matches.
              </p>
            </div>
          </div>
        ) : (
          <div className="row g-3 g-md-4">
            {matches.map((prop) => {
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
                <div key={prop.id} className="col-md-6 col-xl-4">
                  <div className="card h-100 nyumba-match-card">
                    <div className="card-body p-3 p-sm-4 d-flex flex-column">
                      <div className="d-flex justify-content-between align-items-center gap-2 mb-2">
                        <span className="nyumba-type-badge">
                          {(prop.property_type || "rental").replace(/_/g, " ")}
                        </span>
                        {prop.match_score !== undefined &&
                          prop.match_score !== null && (
                            <span className="nyumba-score-badge">
                              ★ {prop.match_score}% Match
                            </span>
                          )}
                      </div>

                      <h5 className="card-title fw-bold mb-1">{prop.title}</h5>

                      <p className="small nyumba-subcopy mb-3 d-flex align-items-center gap-1">
                        <span>{locText}</span>
                      </p>

                      <div className="mb-3">
                        <span className="nyumba-rent-pill">
                          KES {Number(prop.monthly_rent || 0).toLocaleString()}{" "}
                          / mo
                        </span>
                      </div>

                      <div className="small fw-semibold mb-3 d-flex align-items-center gap-3">
                        <span>{prop.bedrooms} Bed</span>
                        <span>&bull;</span>
                        <span>{prop.bathrooms} Bath</span>
                      </div>

                      <div className="mt-auto d-flex gap-2 pt-3 border-top nyumba-divider">
                        <Link
                          to={`/properties/${prop.id}`}
                          className="btn nyumba-outline-btn btn-sm flex-grow-1 text-center"
                        >
                          View Details
                        </Link>
                        <button
                          type="button"
                          className="btn nyumba-primary-btn btn-sm px-3"
                          onClick={() => handleShortlist(prop.id)}
                        >
                          <span>Shortlist</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}