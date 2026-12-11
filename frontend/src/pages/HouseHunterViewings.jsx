import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTheme } from "./Theme.jsx";

const API_BASE =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api";

function getAuthToken() {
  return (
    localStorage.getItem("token") ||
    localStorage.getItem("authToken") ||
    localStorage.getItem("access_token") ||
    ""
  );
}

function formatStatusBadge(status) {
  switch ((status || "").toLowerCase()) {
    case "confirmed":
      return "bg-success text-white";
    case "rescheduled":
      return "bg-warning text-dark";
    case "completed":
      return "bg-primary text-white";
    case "cancelled":
    case "no_show":
      return "bg-danger text-white";
    default:
      return "bg-secondary text-white";
  }
}

export default function HouseHunterViewings() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  const [viewings, setViewings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  const fetchViewings = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setLoading(false);
      setError("Please sign in to view your scheduled property viewings.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/viewings/`, {
        headers: {
          Authorization: `Token ${token}`,
        },
      });
      if (res.status === 401) {
        navigate("/login");
        return;
      }
      if (!res.ok) {
        throw new Error(`Failed to load viewings (${res.status}).`);
      }
      const data = await res.json();
      setViewings(Array.isArray(data) ? data : data.results || []);
    } catch (err) {
      setError(err.message || "Could not load your viewings.");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    fetchViewings();
  }, [fetchViewings]);

  async function handleAcceptSlot(viewing, slot) {
    const token = getAuthToken();
    if (!token || !slot) return;
    setBusyId(viewing.id);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/viewings/${viewing.id}/`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Token ${token}`,
        },
        body: JSON.stringify({
          preferred_time_slot: slot,
          status: "confirmed",
          proposed_slots: [],
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.preferred_time_slot || data.detail || "Could not confirm slot."
        );
      }
      await fetchViewings();
    } catch (err) {
      setError(err.message || "Failed to accept alternative slot.");
    } finally {
      setBusyId("");
    }
  }

  async function handleCancelViewing(viewingId) {
    const token = getAuthToken();
    if (!token) return;
    setBusyId(viewingId);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/viewings/${viewingId}/`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Token ${token}`,
        },
        body: JSON.stringify({ status: "cancelled" }),
      });
      if (!res.ok) {
        throw new Error("Could not cancel viewing.");
      }
      await fetchViewings();
    } catch (err) {
      setError(err.message || "Failed to cancel viewing.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <div
      className={`nyumba-hunter-viewings py-4 pb-5 ${
        isDark ? "nyumba-hv--dark" : "nyumba-hv--light"
      }`}
    >
      <style>{`
        .nyumba-hunter-viewings {
          --burgundy: #7a1c31;
          --burgundy-dark: #5c1324;
          --burgundy-light: #992640;
          min-height: 100%;
          background-color: var(--page-bg);
          color: var(--text-main);
        }
        .nyumba-hv--light {
          --page-bg: #fffdfd;
          --surface-card: #ffffff;
          --surface-subtle: #faf7f8;
          --border-subtle: #e5d8dc;
          --text-main: #0f172a;
          --text-muted: #475569;
          --btn-secondary-bg: #ffffff;
          --btn-secondary-border: #cbd5e1;
          --accent-text: #7a1c31;
        }
        .nyumba-hv--dark {
          --page-bg: #111114;
          --surface-card: #18181b;
          --surface-subtle: #222226;
          --border-subtle: #33333a;
          --text-main: #f8fafc;
          --text-muted: #cbd5e1;
          --btn-secondary-bg: #222226;
          --btn-secondary-border: #475569;
          --accent-text: #fda4af;
        }
        .nyumba-hunter-viewings h1,
        .nyumba-hunter-viewings h2,
        .nyumba-hunter-viewings p,
        .nyumba-hunter-viewings strong {
          color: var(--text-main);
        }
        .nyumba-hv-card {
          background-color: var(--surface-card) !important;
          border: 1px solid var(--border-subtle) !important;
          border-radius: 1rem;
          color: var(--text-main) !important;
        }
        .nyumba-hv-note {
          background-color: var(--surface-subtle) !important;
          border: 1px solid var(--border-subtle) !important;
          color: var(--text-main) !important;
        }
        .nyumba-hv-muted {
          color: var(--text-muted) !important;
        }
        .nyumba-hv-accent,
        .nyumba-hv-accent:hover,
        .nyumba-hv-accent:focus {
          color: var(--accent-text) !important;
        }
        .nyumba-hv-btn-primary,
        .nyumba-hv-btn-primary:hover,
        .nyumba-hv-btn-primary:focus {
          background: linear-gradient(135deg, var(--burgundy-light), var(--burgundy-dark));
          border: none;
          color: #ffffff !important;
          font-weight: 600;
          border-radius: 0.65rem;
        }
        .nyumba-hv-btn-secondary,
        .nyumba-hv-btn-secondary:hover,
        .nyumba-hv-btn-secondary:focus {
          background-color: var(--btn-secondary-bg) !important;
          border: 1.5px solid var(--btn-secondary-border) !important;
          color: var(--text-main) !important;
          font-weight: 600;
          border-radius: 0.65rem;
        }
      `}</style>

      <div className="container">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
          <div>
            <h1 className="h3 mb-1 fw-bold">My Property Viewings</h1>
            <p className="nyumba-hv-muted mb-0 small">
              Track physical and virtual tours, proposed alternative slots, and
              viewing links.
            </p>
          </div>
          <div className="d-flex flex-wrap gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="btn nyumba-hv-btn-secondary btn-sm px-3 py-2"
            >
              {isDark ? "Light Mode" : "Dark Mode"}
            </button>
            <Link
              to="/my-activity"
              className="btn nyumba-hv-btn-secondary btn-sm px-3 py-2"
            >
              All Activity
            </Link>
            <Link to="/" className="btn nyumba-hv-btn-primary btn-sm px-3 py-2">
              Browse Listings
            </Link>
          </div>
        </div>

        {error && (
          <div className="alert alert-danger d-flex align-items-center justify-content-between">
            <span>{error}</span>
            {!getAuthToken() && (
              <Link to="/login" className="btn btn-sm btn-danger ms-3">
                Log In
              </Link>
            )}
          </div>
        )}

        {loading ? (
          <div className="text-center py-5 nyumba-hv-muted">
            Loading viewings...
          </div>
        ) : viewings.length === 0 ? (
          <div className="card nyumba-hv-card border-0 shadow-sm p-4 text-center">
            <p className="mb-3 nyumba-hv-muted">
              You have not booked any property viewings yet.
            </p>
            <div>
              <Link to="/" className="btn nyumba-hv-btn-primary btn-sm px-4 py-2">
                Explore Available Properties
              </Link>
            </div>
          </div>
        ) : (
          <div className="row g-3">
            {viewings.map((v) => {
              const prop = v.property_detail || {};
              const slots = Array.isArray(v.proposed_slots)
                ? v.proposed_slots
                : [];
              const isBusy = busyId === v.id;

              return (
                <div key={v.id} className="col-12 col-md-6">
                  <div className="card nyumba-hv-card border-0 shadow-sm h-100">
                    <div className="card-body d-flex flex-column justify-content-between">
                      <div>
                        <div className="d-flex align-items-start justify-content-between gap-2 mb-2">
                          <div>
                            <h2 className="h6 mb-1 fw-bold">
                              {prop.title || `Property #${v.property}`}
                            </h2>
                            <div className="small nyumba-hv-muted">
                              {v.viewing_mode_display || v.viewing_mode} &bull;{" "}
                              {v.preferred_date} &bull; {v.preferred_time_slot}
                            </div>
                          </div>
                          <span className={`badge ${formatStatusBadge(v.status)}`}>
                            {v.status}
                          </span>
                        </div>

                        {v.meeting_link && (
                          <div className="small mb-2">
                            <strong>Tour Link:</strong>{" "}
                            <a
                              href={v.meeting_link}
                              target="_blank"
                              rel="noreferrer"
                              className="nyumba-hv-accent"
                            >
                              {v.meeting_link}
                            </a>
                          </div>
                        )}

                        {v.landlord_note && (
                          <div className="small nyumba-hv-note rounded p-2 mb-2">
                            <strong>Landlord Note:</strong> {v.landlord_note}
                          </div>
                        )}

                        {v.status === "rescheduled" && slots.length > 0 && (
                          <div className="mb-2">
                            <div className="small fw-semibold mb-1">
                              Proposed Alternative Slots:
                            </div>
                            <div className="d-flex flex-wrap gap-1">
                              {slots.map((slot) => (
                                <button
                                  key={slot}
                                  type="button"
                                  className="btn btn-outline-success btn-sm"
                                  disabled={isBusy}
                                  onClick={() => handleAcceptSlot(v, slot)}
                                >
                                  Accept {slot}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      <div
                        className="d-flex align-items-center justify-content-between pt-3 mt-2"
                        style={{
                          borderTop: `1px solid ${
                            isDark ? "#33333a" : "#e5d8dc"
                          }`,
                        }}
                      >
                        <Link
                          to={`/properties/${v.property}`}
                          className="btn btn-link btn-sm p-0 text-decoration-none nyumba-hv-accent fw-semibold"
                        >
                          View Listing
                        </Link>

                        {!["cancelled", "completed", "no_show"].includes(
                          (v.status || "").toLowerCase()
                        ) && (
                          <button
                            type="button"
                            className="btn btn-outline-danger btn-sm"
                            disabled={isBusy}
                            onClick={() => handleCancelViewing(v.id)}
                          >
                            Cancel Viewing
                          </button>
                        )}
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