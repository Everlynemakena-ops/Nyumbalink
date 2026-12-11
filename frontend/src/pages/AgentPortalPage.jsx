import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import apiClient, { extractErrorMessage } from "../api";
import { useAuth } from "../AuthContext.jsx";

export default function AgentPortalPage() {
  const { isAuthenticated, isLandlord, user } = useAuth();
  const hasPortalAccess = isAuthenticated && (isLandlord || user?.role === "agent");

  const [properties, setProperties] = useState([]);
  const [viewings, setViewings] = useState([]);
  const [applications, setApplications] = useState([]);
  const [notesById, setNotesById] = useState({});
  const [linksByViewingId, setLinksByViewingId] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  // Landlord/agent move-in checklist state
  const [activeChecklistApp, setActiveChecklistApp] = useState(null);
  const [checklistForm, setChecklistForm] = useState({
    water_meter_reading: "",
    electricity_meter_reading: "",
    deposit_receipt_reference: "",
    keys_handed_over: false,
    inventory_notes: "",
    tenant_confirmed: false,
    landlord_confirmed: false,
  });
  const [checklistLoading, setChecklistLoading] = useState(false);
  const [checklistSaving, setChecklistSaving] = useState(false);

  const loadLandlordData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [propRes, viewRes, appRes] = await Promise.all([
        apiClient.get("/properties/?mine=true"),
        apiClient.get("/viewings/"),
        apiClient.get("/applications/"),
      ]);

      const ownedProps = Array.isArray(propRes.data)
        ? propRes.data
        : propRes.data.results || [];
      setProperties(ownedProps);

      const viewList = Array.isArray(viewRes.data)
        ? viewRes.data
        : viewRes.data.results || [];
      setViewings(viewList);

      const appList = Array.isArray(appRes.data)
        ? appRes.data
        : appRes.data.results || [];
      setApplications(appList);
    } catch (err) {
      setError(
        extractErrorMessage(err, "Failed to load landlord dashboard data.")
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (hasPortalAccess) {
      loadLandlordData();
    } else {
      setLoading(false);
    }
  }, [hasPortalAccess, loadLandlordData]);

  const setNoteValue = (key, value) => {
    setNotesById((prev) => ({ ...prev, [key]: value }));
  };

  const setMeetingLinkValue = (viewingId, value) => {
    setLinksByViewingId((prev) => ({ ...prev, [viewingId]: value }));
  };

  const handleViewingStatus = async (viewing, newStatus, label) => {
    setError("");
    setFeedback("");
    setBusyId(viewing.id);
    const noteKey = `viewing-${viewing.id}`;
    const payload = { status: newStatus };
    if (notesById[noteKey] !== undefined) {
      payload.landlord_note = notesById[noteKey];
    }
    if (linksByViewingId[viewing.id] !== undefined) {
      payload.meeting_link = linksByViewingId[viewing.id].trim();
    } else if (viewing.meeting_link) {
      payload.meeting_link = viewing.meeting_link;
    }

    try {
      await apiClient.patch(`/viewings/${viewing.id}/`, payload);
      setFeedback(`Viewing request ${label}.`);
      await loadLandlordData();
    } catch (err) {
      setError(
        extractErrorMessage(err, "Could not update viewing request.")
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleApplicationStatus = async (appId, newStatus, label) => {
    setError("");
    setFeedback("");
    setBusyId(appId);
    const noteKey = `app-${appId}`;
    const payload = { status: newStatus };
    if (notesById[noteKey] !== undefined) {
      payload.landlord_note = notesById[noteKey];
    }

    try {
      await apiClient.patch(`/applications/${appId}/`, payload);
      setFeedback(`Rental application ${label}.`);
      await loadLandlordData();
    } catch (err) {
      setError(
        extractErrorMessage(err, "Could not update rental application.")
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteProperty = async (propertyId) => {
    setError("");
    setFeedback("");
    setBusyId(propertyId);
    try {
      await apiClient.delete(`/properties/${propertyId}/`);
      setConfirmDeleteId(null);
      setFeedback("Property deleted.");
      await loadLandlordData();
    } catch (err) {
      setError(extractErrorMessage(err, "Could not delete property."));
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenChecklist = async (app) => {
    setActiveChecklistApp(app);
    setChecklistLoading(true);
    setError("");
    try {
      const res = await apiClient.get(`/applications/${app.id}/checklist/`);
      setChecklistForm({
        water_meter_reading: res.data.water_meter_reading || "",
        electricity_meter_reading: res.data.electricity_meter_reading || "",
        deposit_receipt_reference: res.data.deposit_receipt_reference || "",
        keys_handed_over: Boolean(res.data.keys_handed_over),
        inventory_notes: res.data.inventory_notes || "",
        tenant_confirmed: Boolean(res.data.tenant_confirmed),
        landlord_confirmed: Boolean(res.data.landlord_confirmed),
      });
    } catch (err) {
      setError(extractErrorMessage(err, "Could not load move-in checklist."));
      setActiveChecklistApp(null);
    } finally {
      setChecklistLoading(false);
    }
  };

  const handleSaveChecklist = async (e) => {
    e.preventDefault();
    if (!activeChecklistApp) return;
    setChecklistSaving(true);
    setError("");
    setFeedback("");
    try {
      await apiClient.patch(`/applications/${activeChecklistApp.id}/checklist/`, {
        water_meter_reading: checklistForm.water_meter_reading,
        electricity_meter_reading: checklistForm.electricity_meter_reading,
        deposit_receipt_reference: checklistForm.deposit_receipt_reference,
        keys_handed_over: checklistForm.keys_handed_over,
        inventory_notes: checklistForm.inventory_notes,
        landlord_confirmed: checklistForm.landlord_confirmed,
      });
      setFeedback("Move-in checklist saved.");
      setActiveChecklistApp(null);
      await loadLandlordData();
    } catch (err) {
      setError(extractErrorMessage(err, "Could not save move-in checklist."));
    } finally {
      setChecklistSaving(false);
    }
  };

  const themeStyles = (
    <style>{`
      :root {
        --nyumba-mulberry: #882d52;
        --nyumba-mulberry-dark: #6c2140;
        --nyumba-mulberry-light: #a33b67;
        --nyumba-mulberry-rgb: 136, 45, 82;
        --nyumba-text: #111827;
        --nyumba-text-soft: #1f2937;
      }
      .nyumba-landlord-page,
      .nyumba-landlord-page h1,
      .nyumba-landlord-page h2,
      .nyumba-landlord-page h3,
      .nyumba-landlord-page h4,
      .nyumba-landlord-page h5,
      .nyumba-landlord-page p,
      .nyumba-landlord-page label,
      .nyumba-landlord-page span,
      .nyumba-landlord-page td,
      .nyumba-landlord-page th,
      .nyumba-landlord-page a,
      .nyumba-landlord-page button {
        color: var(--nyumba-text);
      }
      .nyumba-landlord-page a:hover,
      .nyumba-landlord-page a:focus,
      .nyumba-landlord-page button:hover,
      .nyumba-landlord-page button:focus,
      .nyumba-landlord-page .btn:hover,
      .nyumba-landlord-page .btn:focus,
      .nyumba-landlord-page .btn:active {
        transform: none !important;
        filter: none !important;
        opacity: 1 !important;
      }
      .nyumba-subcopy {
        color: var(--nyumba-text-soft) !important;
      }
      .nyumba-bright-feedback {
        background: linear-gradient(135deg, #ecfdf5 0%, #a7f3d0 100%) !important;
        border: 2px solid #10b981 !important;
        border-left: 6px solid #059669 !important;
        border-radius: 0.9rem;
        padding: 0.9rem 1.15rem;
        box-shadow: 0 10px 24px -10px rgba(16, 185, 129, 0.45);
        color: var(--nyumba-text) !important;
      }
      .nyumba-bright-feedback span {
        color: var(--nyumba-text) !important;
        font-weight: 700;
        font-size: 0.96rem;
      }
      .nyumba-bright-feedback-badge {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 26px;
        height: 26px;
        border-radius: 50%;
        background-color: #10b981;
        color: #ffffff !important;
        flex-shrink: 0;
      }
      .nyumba-bright-error {
        background: linear-gradient(135deg, #fffbeb 0%, #fde68a 100%) !important;
        border: 2px solid #f59e0b !important;
        border-left: 6px solid #d97706 !important;
        border-radius: 0.9rem;
        padding: 0.9rem 1.15rem;
        box-shadow: 0 10px 24px -10px rgba(245, 158, 11, 0.4);
        color: var(--nyumba-text) !important;
        font-weight: 700;
      }
      .nyumba-section-eyebrow {
        display: inline-flex;
        align-items: center;
        gap: 0.45rem;
        padding: 0.3rem 0.78rem;
        border-radius: 999px;
        background-color: rgba(var(--nyumba-mulberry-rgb), 0.08);
        border: 1px solid rgba(var(--nyumba-mulberry-rgb), 0.22);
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
        background-color: var(--nyumba-mulberry-light);
      }
      .nyumba-panel-card {
        background: #ffffff;
        border-radius: 1.15rem;
        border: 1px solid rgba(var(--nyumba-mulberry-rgb), 0.14);
        box-shadow: 0 12px 28px -16px rgba(var(--nyumba-mulberry-rgb), 0.14);
        position: relative;
        overflow: hidden;
        color: var(--nyumba-text);
      }
      .nyumba-panel-card::before {
        content: "";
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 3px;
        background: linear-gradient(90deg, var(--nyumba-mulberry), var(--nyumba-mulberry-light));
      }
      .nyumba-stat-card {
        background: #ffffff;
        border-radius: 1rem;
        border: 1px solid rgba(var(--nyumba-mulberry-rgb), 0.14);
        padding: 0.95rem 1.1rem;
        color: var(--nyumba-text);
      }
      .nyumba-primary-btn,
      .nyumba-primary-btn:hover,
      .nyumba-primary-btn:focus,
      .nyumba-primary-btn:active {
        background: linear-gradient(135deg, var(--nyumba-mulberry-light) 0%, var(--nyumba-mulberry) 100%) !important;
        border: none !important;
        color: #ffffff !important;
        border-radius: 0.65rem;
        font-weight: 600;
        padding: 0.48rem 0.95rem;
        box-shadow: 0 6px 16px -6px rgba(var(--nyumba-mulberry-rgb), 0.45) !important;
      }
      .nyumba-primary-btn span,
      .nyumba-primary-btn:hover span,
      .nyumba-primary-btn:focus span {
        color: #ffffff !important;
      }
      .nyumba-outline-btn,
      .nyumba-outline-btn:hover,
      .nyumba-outline-btn:focus,
      .nyumba-outline-btn:active {
        background-color: rgba(var(--nyumba-mulberry-rgb), 0.05) !important;
        border: 1px solid rgba(var(--nyumba-mulberry-rgb), 0.32) !important;
        color: var(--nyumba-text) !important;
        border-radius: 0.65rem;
        font-weight: 600;
        padding: 0.38rem 0.78rem;
      }
      .nyumba-confirm-btn,
      .nyumba-confirm-btn:hover,
      .nyumba-confirm-btn:focus,
      .nyumba-confirm-btn:active {
        background-color: rgba(var(--nyumba-mulberry-rgb), 0.12) !important;
        border: 1px solid rgba(var(--nyumba-mulberry-rgb), 0.42) !important;
        color: var(--nyumba-text) !important;
        border-radius: 0.65rem;
        font-weight: 700;
        padding: 0.38rem 0.78rem;
      }
      .nyumba-neutral-btn,
      .nyumba-neutral-btn:hover,
      .nyumba-neutral-btn:focus,
      .nyumba-neutral-btn:active {
        background-color: #f9f6f8 !important;
        border: 1px solid #dfd2d9 !important;
        color: var(--nyumba-text) !important;
        border-radius: 0.65rem;
        font-weight: 600;
        padding: 0.38rem 0.78rem;
      }
      .nyumba-danger-btn,
      .nyumba-danger-btn:hover,
      .nyumba-danger-btn:focus,
      .nyumba-danger-btn:active {
        background-color: #ffffff !important;
        border: 1px solid rgba(var(--nyumba-mulberry-rgb), 0.34) !important;
        color: var(--nyumba-text) !important;
        border-radius: 0.65rem;
        font-weight: 600;
        padding: 0.38rem 0.78rem;
      }
      .nyumba-status-pill {
        display: inline-block;
        padding: 0.24rem 0.66rem;
        border-radius: 999px;
        background-color: rgba(var(--nyumba-mulberry-rgb), 0.08);
        border: 1px solid rgba(var(--nyumba-mulberry-rgb), 0.24);
        color: var(--nyumba-text) !important;
        font-size: 0.68rem;
        font-weight: 800;
        letter-spacing: 0.04em;
        text-transform: uppercase;
      }
      .nyumba-count-pill {
        display: inline-flex;
        align-items: center;
        padding: 0.24rem 0.72rem;
        border-radius: 999px;
        background-color: #f9f6f8;
        border: 1px solid rgba(var(--nyumba-mulberry-rgb), 0.16);
        font-size: 0.78rem;
        font-weight: 700;
        color: var(--nyumba-text) !important;
      }
      .nyumba-inline-link,
      .nyumba-inline-link:hover,
      .nyumba-inline-link:focus {
        color: var(--nyumba-text) !important;
        font-weight: 700;
        text-decoration: underline;
        text-decoration-color: rgba(var(--nyumba-mulberry-rgb), 0.45);
        text-underline-offset: 3px;
      }
      .nyumba-table th,
      .nyumba-table td {
        border-color: rgba(var(--nyumba-mulberry-rgb), 0.1) !important;
        color: var(--nyumba-text) !important;
        padding: 0.78rem 0.85rem;
        background-color: #ffffff !important;
      }
      .nyumba-table thead th {
        background-color: #f9f6f8 !important;
        font-size: 0.74rem;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }
      .nyumba-input {
        border-radius: 0.68rem;
        border-color: #dfd2d9;
        background-color: #fcfafb;
        color: var(--nyumba-text) !important;
        font-size: 0.88rem;
        padding: 0.48rem 0.72rem;
      }
      .nyumba-input::placeholder {
        color: #374151;
        opacity: 0.85;
      }
      .nyumba-input:focus {
        background-color: #ffffff;
        color: var(--nyumba-text) !important;
        border-color: var(--nyumba-mulberry-light);
        box-shadow: 0 0 0 0.2rem rgba(var(--nyumba-mulberry-rgb), 0.14);
      }
      .nyumba-check-input {
        border-color: rgba(var(--nyumba-mulberry-rgb), 0.45);
      }
      .nyumba-check-input:checked {
        background-color: var(--nyumba-mulberry);
        border-color: var(--nyumba-mulberry);
      }
      .nyumba-spinner {
        color: var(--nyumba-mulberry) !important;
      }
    `}</style>
  );

  if (!hasPortalAccess) {
    return (
      <div className="container py-5 nyumba-landlord-page">
        {themeStyles}
        <div className="row justify-content-center">
          <div className="col-md-7 col-lg-5">
            <div className="card nyumba-panel-card">
              <div className="card-body p-4 p-sm-5 text-center">
                <div
                  className="d-inline-flex align-items-center justify-content-center mb-3"
                  style={{
                    width: "48px",
                    height: "48px",
                    borderRadius: "14px",
                    background: "linear-gradient(135deg, #a33b67 0%, #882d52 100%)",
                    color: "#ffffff",
                  }}
                  aria-hidden="true"
                >
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M3 10.5L12 3l9 7.5" />
                    <path d="M5 9.5V20h14V9.5" />
                    <path d="M10 20v-6h4v6" />
                  </svg>
                </div>
                <h4 className="fw-bold mb-2">Landlord or Agent Account Required</h4>
                <p className="small nyumba-subcopy mb-4" style={{ lineHeight: 1.6 }}>
                  Sign in with a landlord or registered agent account to manage listings, viewings, and applications.
                </p>
                <Link to="/login" className="btn nyumba-primary-btn px-4">
                  <span>Go to Login</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container py-3 py-lg-4 nyumba-landlord-page">
      {themeStyles}

      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div>
          <span className="nyumba-section-eyebrow mb-1">
            <span className="nyumba-eyebrow-dot" aria-hidden="true" />
            <span>Landlord &amp; Agent Workspace</span>
          </span>
          <h1 className="h3 fw-bold mb-1">Property &amp; Viewing Dashboard</h1>
          <p className="small nyumba-subcopy mb-0">
            Manage your rental listings, respond to viewing requests, and review applications.
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <Link to="/profile" className="btn nyumba-outline-btn">
            Verification &amp; Profile
          </Link>
          <Link to="/landlord/add-property" className="btn nyumba-primary-btn">
            <span>+ List New Property</span>
          </Link>
        </div>
      </div>

      {feedback && (
        <div
          className="nyumba-bright-feedback d-flex align-items-center justify-content-between gap-3 mb-4"
          role="alert"
        >
          <div className="d-flex align-items-center gap-2">
            <span className="nyumba-bright-feedback-badge" aria-hidden="true">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#ffffff"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </span>
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            className="btn-close"
            aria-label="Close"
            onClick={() => setFeedback("")}
          />
        </div>
      )}

      {error && (
        <div className="nyumba-bright-error mb-4" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="card nyumba-panel-card">
          <div className="card-body text-center py-5">
            <div className="spinner-border nyumba-spinner" role="status" />
            <p className="fw-semibold mt-2 mb-0">Loading workspace...</p>
          </div>
        </div>
      ) : (
        <>
          <div className="row g-3 mb-4">
            <div className="col-sm-4">
              <div className="nyumba-stat-card">
                <div className="small nyumba-subcopy fw-semibold">Listed Properties</div>
                <div className="h4 fw-bold mb-0 mt-1">{properties.length}</div>
              </div>
            </div>
            <div className="col-sm-4">
              <div className="nyumba-stat-card">
                <div className="small nyumba-subcopy fw-semibold">Viewing Requests</div>
                <div className="h4 fw-bold mb-0 mt-1">{viewings.length}</div>
              </div>
            </div>
            <div className="col-sm-4">
              <div className="nyumba-stat-card">
                <div className="small nyumba-subcopy fw-semibold">Rental Applications</div>
                <div className="h4 fw-bold mb-0 mt-1">{applications.length}</div>
              </div>
            </div>
          </div>

          <div className="card nyumba-panel-card mb-4">
            <div className="card-body p-4">
              <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
                <h4 className="h5 fw-bold mb-0">My Properties</h4>
                <span className="nyumba-count-pill">{properties.length} Listed</span>
              </div>

              {properties.length === 0 ? (
                <p className="small nyumba-subcopy mb-0">
                  You haven&apos;t listed any properties yet. Click{" "}
                  <Link to="/landlord/add-property" className="nyumba-inline-link">
                    + List New Property
                  </Link>{" "}
                  to add one.
                </p>
              ) : (
                <div className="table-responsive">
                  <table className="table align-middle mb-0 nyumba-table">
                    <thead>
                      <tr>
                        <th>Title</th>
                        <th>Location</th>
                        <th>Monthly Rent</th>
                        <th>Status</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {properties.map((prop) => {
                        const loc =
                          prop.location_detail?.display_name ||
                          [
                            prop.location_detail?.estate_or_area,
                            prop.location_detail?.town_or_subcounty,
                            prop.location_detail?.county,
                          ]
                            .filter(Boolean)
                            .join(", ") ||
                          "-";
                        const isConfirming = confirmDeleteId === prop.id;

                        return (
                          <tr key={prop.id}>
                            <td className="fw-bold">{prop.title}</td>
                            <td className="small">{loc}</td>
                            <td className="small fw-bold">
                              KES {Number(prop.monthly_rent || 0).toLocaleString()}
                            </td>
                            <td>
                              <span className="nyumba-status-pill">
                                {(prop.status || "available").replace(/_/g, " ")}
                              </span>
                            </td>
                            <td className="text-end">
                              <div className="d-inline-flex flex-wrap justify-content-end gap-2">
                                <Link
                                  to={`/properties/${prop.id}`}
                                  className="btn nyumba-outline-btn btn-sm"
                                >
                                  View
                                </Link>
                                {isConfirming ? (
                                  <>
                                    <button
                                      type="button"
                                      className="btn nyumba-danger-btn btn-sm"
                                      disabled={busyId === prop.id}
                                      onClick={() => handleDeleteProperty(prop.id)}
                                    >
                                      {busyId === prop.id ? "Deleting..." : "Confirm Delete"}
                                    </button>
                                    <button
                                      type="button"
                                      className="btn nyumba-neutral-btn btn-sm"
                                      onClick={() => setConfirmDeleteId(null)}
                                    >
                                      Keep
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    className="btn nyumba-danger-btn btn-sm"
                                    disabled={busyId === prop.id}
                                    onClick={() => setConfirmDeleteId(prop.id)}
                                  >
                                    Delete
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

          <div className="card nyumba-panel-card mb-4">
            <div className="card-body p-4">
              <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
                <h4 className="h5 fw-bold mb-0">Viewing Requests</h4>
                <span className="nyumba-count-pill">{viewings.length} Requests</span>
              </div>

              {viewings.length === 0 ? (
                <p className="small nyumba-subcopy mb-0">No viewing requests yet.</p>
              ) : (
                <div className="table-responsive">
                  <table className="table align-middle mb-0 nyumba-table">
                    <thead>
                      <tr>
                        <th>Property</th>
                        <th>Applicant</th>
                        <th>Date, Slot &amp; Mode</th>
                        <th>Status</th>
                        <th>Note &amp; Tour Link</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewings.map((v) => {
                        const noteKey = `viewing-${v.id}`;
                        const isVirtual = v.viewing_mode === "virtual";
                        return (
                          <tr key={v.id}>
                            <td className="fw-semibold">
                              {v.property_detail?.title || `Property #${v.property}`}
                            </td>
                            <td className="small">
                              {v.house_hunter_detail?.full_name ||
                                v.house_hunter_detail?.username ||
                                `Hunter #${v.house_hunter}`}
                            </td>
                            <td className="small fw-medium">
                              <div>
                                {v.preferred_date}
                                {v.preferred_time_slot
                                  ? ` • ${v.preferred_time_slot}`
                                  : ""}
                              </div>
                              <div className="nyumba-subcopy">
                                {isVirtual ? "Virtual Tour" : "Physical Visit"}
                              </div>
                            </td>
                            <td>
                              <span className="nyumba-status-pill">
                                {(v.status || "requested").replace(/_/g, " ")}
                              </span>
                            </td>
                            <td style={{ minWidth: "210px" }}>
                              <input
                                type="text"
                                className="form-control form-control-sm nyumba-input mb-1"
                                placeholder="Optional note to hunter..."
                                value={notesById[noteKey] ?? v.landlord_note ?? ""}
                                onChange={(e) => setNoteValue(noteKey, e.target.value)}
                              />
                              {isVirtual && (
                                <input
                                  type="url"
                                  className="form-control form-control-sm nyumba-input"
                                  placeholder="Virtual call / WhatsApp link..."
                                  value={linksByViewingId[v.id] ?? v.meeting_link ?? ""}
                                  onChange={(e) =>
                                    setMeetingLinkValue(v.id, e.target.value)
                                  }
                                />
                              )}
                            </td>
                            <td className="text-end">
                              <div className="d-inline-flex gap-2">
                                <button
                                  type="button"
                                  className="btn nyumba-confirm-btn btn-sm"
                                  disabled={busyId === v.id}
                                  onClick={() =>
                                    handleViewingStatus(v, "confirmed", "confirmed")
                                  }
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  className="btn nyumba-danger-btn btn-sm"
                                  disabled={busyId === v.id}
                                  onClick={() =>
                                    handleViewingStatus(v, "cancelled", "cancelled")
                                  }
                                >
                                  Decline
                                </button>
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

          <div className="card nyumba-panel-card">
            <div className="card-body p-4">
              <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
                <h4 className="h5 fw-bold mb-0">Rental Applications</h4>
                <span className="nyumba-count-pill">
                  {applications.length} Applications
                </span>
              </div>

              {applications.length === 0 ? (
                <p className="small nyumba-subcopy mb-0">
                  No rental applications yet.
                </p>
              ) : (
                <div className="table-responsive">
                  <table className="table align-middle mb-0 nyumba-table">
                    <thead>
                      <tr>
                        <th>Property</th>
                        <th>Applicant</th>
                        <th>Move-In Date</th>
                        <th>Details</th>
                        <th>Status</th>
                        <th>Note to Applicant</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {applications.map((app) => {
                        const noteKey = `app-${app.id}`;
                        const canOpenChecklist = [
                          "approved",
                          "deposit_paid",
                          "active_lease",
                        ].includes(app.status);

                        return (
                          <tr key={app.id}>
                            <td className="fw-semibold">
                              {app.property_detail?.title ||
                                `Property #${app.property}`}
                            </td>
                            <td className="small">
                              {app.applicant_detail?.full_name ||
                                app.applicant_detail?.username ||
                                `Applicant #${app.applicant}`}
                            </td>
                            <td className="small fw-medium">
                              {app.move_in_date || "-"}
                            </td>
                            <td className="small nyumba-subcopy">
                              {app.occupants_count} occupant(s)
                              {app.employment_or_income_note
                                ? ` • ${app.employment_or_income_note}`
                                : ""}
                            </td>
                            <td>
                              <span className="nyumba-status-pill">
                                {(app.status || "submitted").replace(/_/g, " ")}
                              </span>
                            </td>
                            <td style={{ minWidth: "180px" }}>
                              <input
                                type="text"
                                className="form-control form-control-sm nyumba-input"
                                placeholder="Optional feedback..."
                                value={notesById[noteKey] ?? app.landlord_note ?? ""}
                                onChange={(e) => setNoteValue(noteKey, e.target.value)}
                              />
                            </td>
                            <td className="text-end">
                              <div className="d-inline-flex flex-wrap justify-content-end gap-2">
                                <button
                                  type="button"
                                  className="btn nyumba-confirm-btn btn-sm"
                                  disabled={busyId === app.id}
                                  onClick={() =>
                                    handleApplicationStatus(
                                      app.id,
                                      "approved",
                                      "approved"
                                    )
                                  }
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  className="btn nyumba-danger-btn btn-sm"
                                  disabled={busyId === app.id}
                                  onClick={() =>
                                    handleApplicationStatus(
                                      app.id,
                                      "rejected",
                                      "rejected"
                                    )
                                  }
                                >
                                  Reject
                                </button>
                                {canOpenChecklist && (
                                  <button
                                    type="button"
                                    className="btn nyumba-outline-btn btn-sm"
                                    onClick={() => handleOpenChecklist(app)}
                                  >
                                    Checklist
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

          {activeChecklistApp && (
            <div className="card nyumba-panel-card mt-4">
              <div className="card-body p-4">
                <div className="d-flex justify-content-between align-items-start gap-2 mb-3">
                  <div>
                    <h4 className="h5 fw-bold mb-1">
                      Move-In Checklist —{" "}
                      {activeChecklistApp.property_detail?.title}
                    </h4>
                    <p className="small nyumba-subcopy mb-0">
                      Verify meter readings, deposit receipt reference, key handover, and condition notes.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label="Close"
                    onClick={() => setActiveChecklistApp(null)}
                  />
                </div>

                {checklistLoading ? (
                  <div className="text-center py-4">
                    <div className="spinner-border spinner-border-sm nyumba-spinner" />
                  </div>
                ) : (
                  <form onSubmit={handleSaveChecklist}>
                    <div className="row g-3">
                      <div className="col-md-4">
                        <label className="form-label small fw-bold">
                          Water Meter Reading
                        </label>
                        <input
                          type="text"
                          className="form-control nyumba-input"
                          value={checklistForm.water_meter_reading}
                          onChange={(e) =>
                            setChecklistForm((prev) => ({
                              ...prev,
                              water_meter_reading: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div className="col-md-4">
                        <label className="form-label small fw-bold">
                          Electricity Meter Reading
                        </label>
                        <input
                          type="text"
                          className="form-control nyumba-input"
                          value={checklistForm.electricity_meter_reading}
                          onChange={(e) =>
                            setChecklistForm((prev) => ({
                              ...prev,
                              electricity_meter_reading: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div className="col-md-4">
                        <label className="form-label small fw-bold">
                          Deposit Receipt / Ref
                        </label>
                        <input
                          type="text"
                          className="form-control nyumba-input"
                          value={checklistForm.deposit_receipt_reference}
                          onChange={(e) =>
                            setChecklistForm((prev) => ({
                              ...prev,
                              deposit_receipt_reference: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div className="col-12">
                        <label className="form-label small fw-bold">
                          Condition &amp; Inventory Notes
                        </label>
                        <textarea
                          rows={3}
                          className="form-control nyumba-input"
                          value={checklistForm.inventory_notes}
                          onChange={(e) =>
                            setChecklistForm((prev) => ({
                              ...prev,
                              inventory_notes: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div className="col-md-6">
                        <div className="form-check">
                          <input
                            id="landlordKeysHandedOver"
                            type="checkbox"
                            className="form-check-input nyumba-check-input"
                            checked={checklistForm.keys_handed_over}
                            onChange={(e) =>
                              setChecklistForm((prev) => ({
                                ...prev,
                                keys_handed_over: e.target.checked,
                              }))
                            }
                          />
                          <label
                            htmlFor="landlordKeysHandedOver"
                            className="form-check-label small fw-semibold"
                          >
                            Keys handed over to tenant
                          </label>
                        </div>
                      </div>
                      <div className="col-md-6">
                        <div className="form-check">
                          <input
                            id="landlordConfirmedCheck"
                            type="checkbox"
                            className="form-check-input nyumba-check-input"
                            checked={checklistForm.landlord_confirmed}
                            onChange={(e) =>
                              setChecklistForm((prev) => ({
                                ...prev,
                                landlord_confirmed: e.target.checked,
                              }))
                            }
                          />
                          <label
                            htmlFor="landlordConfirmedCheck"
                            className="form-check-label small fw-semibold"
                          >
                            Confirm checklist as landlord / agent
                          </label>
                        </div>
                      </div>
                    </div>

                    <div className="d-flex justify-content-end gap-2 mt-4">
                      <button
                        type="button"
                        className="btn nyumba-neutral-btn btn-sm"
                        onClick={() => setActiveChecklistApp(null)}
                        disabled={checklistSaving}
                      >
                        Close
                      </button>
                      <button
                        type="submit"
                        className="btn nyumba-primary-btn btn-sm"
                        disabled={checklistSaving}
                      >
                        <span>
                          {checklistSaving ? "Saving..." : "Save Checklist"}
                        </span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}