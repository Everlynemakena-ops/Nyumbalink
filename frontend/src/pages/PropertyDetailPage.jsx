import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import apiClient, { extractErrorMessage } from "../api";
import { useAuth } from "../AuthContext.jsx";
import PropertyNavigationMap, {
  extractPropertyCoords,
} from "../components/PropertyNavigationMap";
import { getPropertyDetailImages } from "../utils/propertyImages";

export default function PropertyDetailPage() {
  const { id } = useParams();
  const { isAuthenticated, isHouseHunter } = useAuth();

  const [property, setProperty] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [shortlisted, setShortlisted] = useState(false);
  const [shortlisting, setShortlisting] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [brokenImages, setBrokenImages] = useState({});

  // Viewing form state (physical or virtual)
  const [viewingForm, setViewingForm] = useState({
    preferred_date: "",
    preferred_time_slot: "10:00 AM - 12:00 PM",
    viewing_mode: "physical",
    hunter_notes: "",
  });
  const [submittingViewing, setSubmittingViewing] = useState(false);

  // Rental application form state
  const [appForm, setAppForm] = useState({
    move_in_date: "",
    occupants_count: 1,
    monthly_income: "",
    employment_or_occupation: "",
    message: "",
  });
  const [submittingApp, setSubmittingApp] = useState(false);

  const loadProperty = useCallback(async () => {
    setLoading(true);
    setError("");
    setActiveImageIndex(0);
    setBrokenImages({});
    try {
      const res = await apiClient.get(`/properties/${id}/`);
      setProperty(res.data);

      if (isAuthenticated && isHouseHunter) {
        try {
          const shortRes = await apiClient.get("/shortlist/");
          const list = Array.isArray(shortRes.data)
            ? shortRes.data
            : shortRes.data?.results || [];
          const alreadySaved = list.some(
            (entry) =>
              String(entry.property ?? entry.property_detail?.id) === String(id)
          );
          setShortlisted(alreadySaved);
        } catch {
          // Ignore shortlist check failures so property details still display
        }
      }
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load property details."));
    } finally {
      setLoading(false);
    }
  }, [id, isAuthenticated, isHouseHunter]);

  useEffect(() => {
    loadProperty();
  }, [loadProperty]);

  const handleShortlist = async () => {
    if (shortlisted || shortlisting) return;
    setFeedback("");
    setError("");
    setShortlisting(true);
    try {
      await apiClient.post("/shortlist/", {
        property: property.id,
        is_selected_for_compare: false,
      });
      setShortlisted(true);
      setFeedback("Added to your shortlist.");
    } catch (err) {
      setError(extractErrorMessage(err, "Could not add to shortlist."));
    } finally {
      setShortlisting(false);
    }
  };

  const handleViewingSubmit = async (e) => {
    e.preventDefault();
    setFeedback("");
    setError("");
    setSubmittingViewing(true);
    try {
      await apiClient.post("/viewings/", {
        property: property.id,
        preferred_date: viewingForm.preferred_date,
        preferred_time_slot: viewingForm.preferred_time_slot,
        viewing_mode: viewingForm.viewing_mode,
        hunter_notes: viewingForm.hunter_notes.trim(),
      });
      setFeedback("Viewing request submitted! You will be notified when confirmed.");
      setViewingForm({
        preferred_date: "",
        preferred_time_slot: "10:00 AM - 12:00 PM",
        viewing_mode: "physical",
        hunter_notes: "",
      });
    } catch (err) {
      setError(extractErrorMessage(err, "Could not submit viewing request."));
    } finally {
      setSubmittingViewing(false);
    }
  };

  const handleApplicationSubmit = async (e) => {
    e.preventDefault();
    setFeedback("");
    setError("");
    setSubmittingApp(true);
    try {
      const noteParts = [];
      if (appForm.employment_or_occupation.trim()) {
        noteParts.push(`Occupation: ${appForm.employment_or_occupation.trim()}`);
      }
      if (appForm.monthly_income !== "") {
        noteParts.push(
          `Monthly Income: KES ${Number(appForm.monthly_income).toLocaleString()}`
        );
      }
      if (appForm.message.trim()) {
        noteParts.push(`Notes: ${appForm.message.trim()}`);
      }

      const payload = {
        property: property.id,
        move_in_date: appForm.move_in_date,
        occupants_count: Number(appForm.occupants_count) || 1,
        employment_or_income_note: noteParts.join(" | "),
      };

      await apiClient.post("/applications/", payload);
      setFeedback("Rental application submitted successfully.");
      setAppForm({
        move_in_date: "",
        occupants_count: 1,
        monthly_income: "",
        employment_or_occupation: "",
        message: "",
      });
    } catch (err) {
      setError(extractErrorMessage(err, "Could not submit rental application."));
    } finally {
      setSubmittingApp(false);
    }
  };

  const themeStyles = (
    <style>{`
      :root {
        --nyumba-burgundy: #7a1c31;
        --nyumba-burgundy-dark: #5c1324;
        --nyumba-burgundy-light: #992640;
        --nyumba-burgundy-rgb: 122, 28, 49;
        --nyumba-text: #111827;
        --nyumba-text-soft: #1f2937;
      }
      .nyumba-detail-page,
      .nyumba-detail-page h1,
      .nyumba-detail-page h2,
      .nyumba-detail-page h3,
      .nyumba-detail-page h4,
      .nyumba-detail-page h5,
      .nyumba-detail-page p,
      .nyumba-detail-page label,
      .nyumba-detail-page span,
      .nyumba-detail-page select,
      .nyumba-detail-page option {
        color: var(--nyumba-text);
      }
      .nyumba-subcopy {
        color: var(--nyumba-text-soft) !important;
      }
      .nyumba-detail-card {
        background: #ffffff;
        border-radius: 1.25rem;
        border: 1px solid rgba(var(--nyumba-burgundy-rgb), 0.14);
        box-shadow: 0 18px 40px -18px rgba(45, 10, 18, 0.14);
        position: relative;
        overflow: hidden;
        color: var(--nyumba-text);
      }
      .nyumba-detail-card::before {
        content: "";
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 3.5px;
        background: linear-gradient(90deg, var(--nyumba-burgundy), var(--nyumba-burgundy-light));
      }
      .nyumba-gallery-stage {
        position: relative;
        border-radius: 0.95rem;
        overflow: hidden;
        border: 1px solid rgba(var(--nyumba-burgundy-rgb), 0.14);
        background-color: #fbf9fa;
      }
      .nyumba-gallery-main-img {
        width: 100%;
        height: 350px;
        object-fit: cover;
        display: block;
      }
      .nyumba-gallery-empty {
        height: 220px;
        border-radius: 0.95rem;
        border: 1px dashed rgba(var(--nyumba-burgundy-rgb), 0.25);
        background-color: #fbf9fa;
        color: var(--nyumba-text-soft) !important;
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 600;
      }
      .nyumba-gallery-nav-btn {
        position: absolute;
        top: 50%;
        transform: translateY(-50%);
        width: 36px;
        height: 36px;
        border-radius: 999px;
        border: 1px solid rgba(var(--nyumba-burgundy-rgb), 0.25);
        background: rgba(255, 255, 255, 0.92);
        color: var(--nyumba-text) !important;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .nyumba-gallery-nav-btn.prev {
        left: 12px;
      }
      .nyumba-gallery-nav-btn.next {
        right: 12px;
      }
      .nyumba-thumb-btn {
        padding: 0;
        width: 78px;
        height: 56px;
        border-radius: 0.6rem;
        overflow: hidden;
        border: 2px solid transparent;
        background: #fbf9fa;
        transition: all 0.15s ease;
      }
      .nyumba-thumb-btn.active {
        border-color: var(--nyumba-burgundy);
        box-shadow: 0 0 0 2px rgba(var(--nyumba-burgundy-rgb), 0.18);
      }
      .nyumba-thumb-btn img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
      .nyumba-input,
      .nyumba-select {
        border-radius: 0.7rem;
        border-color: #d6c8cc;
        background-color: #fbf9fa;
        color: var(--nyumba-text) !important;
        font-size: 0.9rem;
        padding: 0.54rem 0.78rem;
        transition: all 0.16s ease;
      }
      .nyumba-input::placeholder {
        color: #374151;
        opacity: 0.85;
      }
      .nyumba-input:focus,
      .nyumba-select:focus {
        background-color: #ffffff;
        color: var(--nyumba-text) !important;
        border-color: var(--nyumba-burgundy);
        box-shadow: 0 0 0 0.2rem rgba(var(--nyumba-burgundy-rgb), 0.15);
      }
      .nyumba-primary-btn {
        background: linear-gradient(135deg, var(--nyumba-burgundy) 0%, var(--nyumba-burgundy-dark) 100%);
        border: none;
        color: #ffffff !important;
        border-radius: 0.75rem;
        font-weight: 600;
        padding: 0.65rem 1.15rem;
        box-shadow: 0 10px 22px -8px rgba(var(--nyumba-burgundy-rgb), 0.6);
        transition: transform 0.15s ease, filter 0.15s ease, box-shadow 0.15s ease;
      }
      .nyumba-primary-btn span {
        color: #ffffff !important;
      }
      .nyumba-primary-btn:hover:not(:disabled) {
        filter: brightness(1.07);
        transform: translateY(-1px);
        box-shadow: 0 14px 26px -8px rgba(var(--nyumba-burgundy-rgb), 0.68);
      }
      .nyumba-primary-btn:disabled {
        opacity: 0.72;
      }
      .nyumba-outline-btn {
        background-color: #ffffff;
        border: 1.5px solid rgba(var(--nyumba-burgundy-rgb), 0.35);
        color: var(--nyumba-text) !important;
        border-radius: 0.75rem;
        font-weight: 600;
        padding: 0.52rem 1rem;
        transition: all 0.15s ease;
      }
      .nyumba-outline-btn:hover:not(:disabled) {
        border-color: var(--nyumba-burgundy);
        background-color: rgba(var(--nyumba-burgundy-rgb), 0.06);
        color: var(--nyumba-text) !important;
      }
      .nyumba-type-pill {
        display: inline-block;
        padding: 0.3rem 0.75rem;
        border-radius: 999px;
        background-color: rgba(var(--nyumba-burgundy-rgb), 0.09);
        border: 1px solid rgba(var(--nyumba-burgundy-rgb), 0.22);
        color: var(--nyumba-text) !important;
        font-size: 0.72rem;
        font-weight: 800;
        letter-spacing: 0.05em;
        text-transform: uppercase;
      }
      .nyumba-status-pill {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        padding: 0.3rem 0.75rem;
        border-radius: 999px;
        background-color: rgba(var(--nyumba-burgundy-rgb), 0.13);
        border: 1.5px solid var(--nyumba-burgundy);
        color: var(--nyumba-text) !important;
        font-size: 0.72rem;
        font-weight: 800;
        text-transform: uppercase;
      }
      .nyumba-verified-pill {
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
        padding: 0.25rem 0.68rem;
        border-radius: 999px;
        background-color: #ecfdf5;
        border: 1px solid #10b981;
        color: #065f46 !important;
        font-size: 0.72rem;
        font-weight: 700;
      }
      .nyumba-rent-banner {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 0.5rem;
        padding: 0.55rem 0.95rem;
        border-radius: 0.85rem;
        background-color: rgba(var(--nyumba-burgundy-rgb), 0.08);
        border: 1px solid rgba(var(--nyumba-burgundy-rgb), 0.16);
      }
      .nyumba-spec-tile {
        padding: 0.7rem 0.9rem;
        border-radius: 0.85rem;
        background-color: #fbf9fa;
        border: 1px solid rgba(var(--nyumba-burgundy-rgb), 0.12);
      }
      .nyumba-amenity-chip {
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
        padding: 0.32rem 0.72rem;
        border-radius: 999px;
        background-color: rgba(var(--nyumba-burgundy-rgb), 0.07);
        border: 1px solid rgba(var(--nyumba-burgundy-rgb), 0.18);
        color: var(--nyumba-text) !important;
        font-size: 0.78rem;
        font-weight: 600;
      }
      .nyumba-spinner {
        color: var(--nyumba-burgundy) !important;
      }
    `}</style>
  );

  if (loading) {
    return (
      <div className="container py-5 text-center nyumba-detail-page">
        {themeStyles}
        <div className="spinner-border nyumba-spinner" role="status" />
        <p className="fw-semibold mt-2 mb-0">Loading property details...</p>
      </div>
    );
  }

  if (error && !property) {
    return (
      <div className="container py-4 nyumba-detail-page">
        {themeStyles}
        <div className="alert alert-danger rounded-3 text-dark fw-medium">{error}</div>
        <Link to="/" className="btn nyumba-outline-btn btn-sm">
          &larr; Back to Explore
        </Link>
      </div>
    );
  }

  if (!property) {
    return null;
  }

  const locText =
    property.location_detail?.display_name ||
    [
      property.location_detail?.estate_or_area,
      property.location_detail?.town_or_subcounty,
      property.location_detail?.county,
    ]
      .filter(Boolean)
      .join(", ") ||
    "Location not specified";

  const isVerifiedListing = Boolean(
    property.is_verified || property.landlord_detail?.is_verified
  );
  const viewingFee = Number(property.viewing_fee ?? 0);
  const hasCoordinates = Boolean(extractPropertyCoords(property));
  const rawGalleryImages = getPropertyDetailImages(property);
  const galleryImages = rawGalleryImages.filter((src) => !brokenImages[src]);
  const safeImageIndex =
    galleryImages.length > 0 ? activeImageIndex % galleryImages.length : 0;
  const activeImageSrc = galleryImages[safeImageIndex] || "";

  const handleImageError = (src) => {
    setBrokenImages((prev) => ({ ...prev, [src]: true }));
    setActiveImageIndex(0);
  };

  const handlePrevImage = () => {
    if (galleryImages.length <= 1) return;
    setActiveImageIndex((prev) =>
      prev === 0 ? galleryImages.length - 1 : prev - 1
    );
  };

  const handleNextImage = () => {
    if (galleryImages.length <= 1) return;
    setActiveImageIndex((prev) =>
      prev === galleryImages.length - 1 ? 0 : prev + 1
    );
  };

  return (
    <div className="container py-4 nyumba-detail-page">
      {themeStyles}

      <div className="mb-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
        <Link to="/" className="btn nyumba-outline-btn btn-sm">
          &larr; Back to Explore
        </Link>
        {isAuthenticated && isHouseHunter && (
          <Link to="/hunter-activity" className="btn nyumba-outline-btn btn-sm">
            View My Bookings &amp; Applications
          </Link>
        )}
      </div>

      {feedback && (
        <div
          className="alert alert-success alert-dismissible d-flex align-items-center rounded-3 shadow-sm text-dark"
          role="alert"
        >
          <span className="fw-semibold">{feedback}</span>
          <button
            type="button"
            className="btn-close"
            aria-label="Close"
            onClick={() => setFeedback("")}
          />
        </div>
      )}

      {error && (
        <div className="alert alert-danger rounded-3 shadow-sm text-dark fw-medium" role="alert">
          {error}
        </div>
      )}

      <div className="row g-4 align-items-start">
        {/* Left Column: Property Details & Pre-Booking Live Location Map */}
        <div className="col-lg-7">
          <div className="card nyumba-detail-card mb-4">
            <div className="card-body p-4">
              <div className="mb-4">
                {activeImageSrc ? (
                  <>
                    <div className="nyumba-gallery-stage">
                      <img
                        src={activeImageSrc}
                        alt={`${property.title} photo ${safeImageIndex + 1}`}
                        className="nyumba-gallery-main-img"
                        onError={() => handleImageError(activeImageSrc)}
                      />
                      {galleryImages.length > 1 && (
                        <>
                          <button
                            type="button"
                            className="nyumba-gallery-nav-btn prev"
                            onClick={handlePrevImage}
                            aria-label="Previous property photo"
                          >
                            &lsaquo;
                          </button>
                          <button
                            type="button"
                            className="nyumba-gallery-nav-btn next"
                            onClick={handleNextImage}
                            aria-label="Next property photo"
                          >
                            &rsaquo;
                          </button>
                        </>
                      )}
                    </div>

                    {galleryImages.length > 1 && (
                      <div className="d-flex flex-wrap align-items-center gap-2 mt-2">
                        {galleryImages.map((src, idx) => (
                          <button
                            key={`${src}-${idx}`}
                            type="button"
                            className={`nyumba-thumb-btn ${
                              idx === safeImageIndex ? "active" : ""
                            }`}
                            onClick={() => setActiveImageIndex(idx)}
                            aria-label={`Select property photo ${idx + 1}`}
                          >
                            <img
                              src={src}
                              alt={`${property.title} thumbnail ${idx + 1}`}
                              onError={() => handleImageError(src)}
                            />
                          </button>
                        ))}
                        <span className="small nyumba-subcopy ms-auto">
                          Photo {safeImageIndex + 1} of {galleryImages.length}
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="nyumba-gallery-empty">
                    No property photos uploaded yet
                  </div>
                )}
              </div>

              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <span className="nyumba-type-pill">
                    {(property.property_type || "rental").replace(/_/g, " ")}
                  </span>
                  {isVerifiedListing ? (
                    <span className="nyumba-verified-pill">✓ Verified Owner / Agent</span>
                  ) : (
                    <span className="badge bg-warning-subtle text-dark border border-warning">
                      Unverified Listing
                    </span>
                  )}
                </div>
                <span className="nyumba-status-pill">
                  {property.status || "available"}
                </span>
              </div>

              <h1 className="h3 fw-bold mb-1">{property.title}</h1>
              <p className="small nyumba-subcopy mb-3 d-flex align-items-center gap-1">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#7a1c31"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
                <span>{locText}</span>
              </p>

              <div className="nyumba-rent-banner mb-4">
                <span className="fs-4 fw-bold">
                  KES {Number(property.monthly_rent || 0).toLocaleString()}
                </span>
                <span className="small fw-semibold">/ month</span>
                {property.deposit_amount ? (
                  <span className="small fw-semibold ms-sm-2">
                    &bull; Deposit: KES {Number(property.deposit_amount).toLocaleString()}
                  </span>
                ) : null}
              </div>

              <div className="row g-2 mb-4">
                <div className="col-6">
                  <div className="nyumba-spec-tile">
                    <div className="small nyumba-subcopy">Bedrooms</div>
                    <div className="fw-bold">{property.bedrooms}</div>
                  </div>
                </div>
                <div className="col-6">
                  <div className="nyumba-spec-tile">
                    <div className="small nyumba-subcopy">Bathrooms</div>
                    <div className="fw-bold">{property.bathrooms}</div>
                  </div>
                </div>
              </div>

              {property.address_notes && (
                <div
                  className="p-3 rounded-3 mb-3"
                  style={{
                    backgroundColor: "#fbf9fa",
                    border: "1px solid rgba(122, 28, 49, 0.1)",
                  }}
                >
                  <div className="small fw-bold mb-1">Directions &amp; Notes</div>
                  <p className="small nyumba-subcopy mb-0" style={{ lineHeight: 1.6 }}>
                    {property.address_notes}
                  </p>
                </div>
              )}

              <p className="mb-3" style={{ lineHeight: 1.7 }}>
                {property.description}
              </p>

              {Array.isArray(property.amenities) && property.amenities.length > 0 && (
                <div className="mb-3">
                  <div className="small fw-bold mb-2">Amenities</div>
                  <div className="d-flex flex-wrap gap-2">
                    {property.amenities.map((amenity, i) => (
                      <span key={i} className="nyumba-amenity-chip">
                        ✓ {amenity}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {property.landlord_detail && (
                <div className="border-top pt-3 mt-3 small nyumba-subcopy">
                  <strong>Listed by:</strong>{" "}
                  {property.landlord_detail.full_name ||
                    property.landlord_detail.username}
                  {property.landlord_detail.phone_number
                    ? ` • ${property.landlord_detail.phone_number}`
                    : ""}
                </div>
              )}

              {isAuthenticated && isHouseHunter && (
                <div className="mt-4">
                  <button
                    type="button"
                    className="btn nyumba-outline-btn"
                    disabled={shortlisted || shortlisting}
                    onClick={handleShortlist}
                  >
                    {shortlisted
                      ? "✓ In Shortlist"
                      : shortlisting
                      ? "Saving..."
                      : "+ Add to Shortlist"}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Available Before Booking: Exact Location, Satellite Toggle, Amenities & Directions */}
          <div className="card nyumba-detail-card mb-4">
            <div className="card-body p-4">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                <div>
                  <h5 className="fw-bold mb-1">Location, Neighbourhood &amp; Directions</h5>
                  <p className="small nyumba-subcopy mb-0">{locText}</p>
                </div>
                <span className="nyumba-verified-pill">Available Before Booking</span>
              </div>

              {hasCoordinates ? (
                <PropertyNavigationMap property={property} height="360px" />
              ) : (
                <div className="p-3 rounded-3 bg-light border small text-dark">
                  Coordinates are not set for this property yet.{" "}
                  {property.address_notes ? `Landmark notes: ${property.address_notes}` : ""}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Viewing & Application Actions */}
        <div className="col-lg-5">
          {!isAuthenticated ? (
            <div className="card nyumba-detail-card">
              <div className="card-body p-4">
                <h5 className="fw-bold mb-2">Sign In to Book or Apply</h5>
                <p className="small nyumba-subcopy mb-3" style={{ lineHeight: 1.6 }}>
                  House hunters can schedule a viewing or submit a rental application once logged in.
                </p>
                <Link to="/login" className="btn nyumba-primary-btn w-100 text-center">
                  <span>Login as House Hunter</span>
                </Link>
              </div>
            </div>
          ) : isHouseHunter ? (
            <>
              <div className="card nyumba-detail-card mb-4">
                <div className="card-body p-4">
                  <h5 className="fw-bold mb-1">Book a Viewing</h5>
                  <p className="small nyumba-subcopy mb-3">
                    {viewingFee > 0 && isVerifiedListing
                      ? `Viewing fee: KES ${viewingFee.toLocaleString()} (verified owner/agent).`
                      : "Free viewing — never send money to unverified accounts before inspecting."}
                  </p>
                  <form onSubmit={handleViewingSubmit}>
                    <div className="mb-3">
                      <label htmlFor="preferred_date" className="form-label small fw-bold">
                        Preferred Date
                      </label>
                      <input
                        id="preferred_date"
                        type="date"
                        className="form-control nyumba-input"
                        value={viewingForm.preferred_date}
                        onChange={(e) =>
                          setViewingForm((prev) => ({
                            ...prev,
                            preferred_date: e.target.value,
                          }))
                        }
                        required
                      />
                    </div>

                    <div className="mb-3">
                      <label htmlFor="preferred_time_slot" className="form-label small fw-bold">
                        Preferred Time Slot
                      </label>
                      <select
                        id="preferred_time_slot"
                        className="form-select nyumba-select"
                        value={viewingForm.preferred_time_slot}
                        onChange={(e) =>
                          setViewingForm((prev) => ({
                            ...prev,
                            preferred_time_slot: e.target.value,
                          }))
                        }
                      >
                        <option value="08:00 AM - 10:00 AM">08:00 AM - 10:00 AM</option>
                        <option value="10:00 AM - 12:00 PM">10:00 AM - 12:00 PM</option>
                        <option value="02:00 PM - 04:00 PM">02:00 PM - 04:00 PM</option>
                        <option value="04:00 PM - 06:00 PM">04:00 PM - 06:00 PM</option>
                      </select>
                    </div>

                    <div className="mb-3">
                      <label htmlFor="viewing_mode" className="form-label small fw-bold">
                        Viewing Mode
                      </label>
                      <select
                        id="viewing_mode"
                        className="form-select nyumba-select"
                        value={viewingForm.viewing_mode}
                        onChange={(e) =>
                          setViewingForm((prev) => ({
                            ...prev,
                            viewing_mode: e.target.value,
                          }))
                        }
                      >
                        <option value="physical">Physical House Visit</option>
                        <option value="virtual">Virtual Video Tour</option>
                      </select>
                    </div>

                    <div className="mb-3">
                      <label htmlFor="hunter_notes" className="form-label small fw-bold">
                        Notes (Optional)
                      </label>
                      <textarea
                        id="hunter_notes"
                        rows="2"
                        className="form-control nyumba-input"
                        placeholder="Any questions or timing notes..."
                        value={viewingForm.hunter_notes}
                        onChange={(e) =>
                          setViewingForm((prev) => ({
                            ...prev,
                            hunter_notes: e.target.value,
                          }))
                        }
                      />
                    </div>

                    <button
                      type="submit"
                      className="btn nyumba-primary-btn w-100"
                      disabled={submittingViewing}
                    >
                      <span>{submittingViewing ? "Booking..." : "Request Viewing"}</span>
                    </button>
                  </form>
                </div>
              </div>

              <div className="card nyumba-detail-card">
                <div className="card-body p-4">
                  <h5 className="fw-bold mb-1">Apply for Rental</h5>
                  <p className="small nyumba-subcopy mb-3">
                    Submit your move-in details directly to the landlord.
                  </p>
                  <form onSubmit={handleApplicationSubmit}>
                    <div className="mb-3">
                      <label htmlFor="move_in_date" className="form-label small fw-bold">
                        Expected Move-In Date
                      </label>
                      <input
                        id="move_in_date"
                        type="date"
                        className="form-control nyumba-input"
                        value={appForm.move_in_date}
                        onChange={(e) =>
                          setAppForm((prev) => ({
                            ...prev,
                            move_in_date: e.target.value,
                          }))
                        }
                        required
                      />
                    </div>

                    <div className="row g-2 mb-3">
                      <div className="col-6">
                        <label htmlFor="occupants_count" className="form-label small fw-bold">
                          Occupants
                        </label>
                        <input
                          id="occupants_count"
                          type="number"
                          min="1"
                          className="form-control nyumba-input"
                          value={appForm.occupants_count}
                          onChange={(e) =>
                            setAppForm((prev) => ({
                              ...prev,
                              occupants_count: e.target.value,
                            }))
                          }
                          required
                        />
                      </div>
                      <div className="col-6">
                        <label htmlFor="monthly_income" className="form-label small fw-bold">
                          Monthly Income (KES)
                        </label>
                        <input
                          id="monthly_income"
                          type="number"
                          min="0"
                          className="form-control nyumba-input"
                          placeholder="Optional"
                          value={appForm.monthly_income}
                          onChange={(e) =>
                            setAppForm((prev) => ({
                              ...prev,
                              monthly_income: e.target.value,
                            }))
                          }
                        />
                      </div>
                    </div>

                    <div className="mb-3">
                      <label htmlFor="employment_or_occupation" className="form-label small fw-bold">
                        Occupation / Employment
                      </label>
                      <input
                        id="employment_or_occupation"
                        type="text"
                        className="form-control nyumba-input"
                        placeholder="e.g., ICT Officer, Teacher, Business"
                        value={appForm.employment_or_occupation}
                        onChange={(e) =>
                          setAppForm((prev) => ({
                            ...prev,
                            employment_or_occupation: e.target.value,
                          }))
                        }
                      />
                    </div>

                    <div className="mb-3">
                      <label htmlFor="app_message" className="form-label small fw-bold">
                        Message to Landlord (Optional)
                      </label>
                      <textarea
                        id="app_message"
                        rows="2"
                        className="form-control nyumba-input"
                        placeholder="Share move-in details or questions..."
                        value={appForm.message}
                        onChange={(e) =>
                          setAppForm((prev) => ({
                            ...prev,
                            message: e.target.value,
                          }))
                        }
                      />
                    </div>

                    <button
                      type="submit"
                      className="btn nyumba-primary-btn w-100"
                      disabled={submittingApp}
                    >
                      <span>
                        {submittingApp ? "Submitting..." : "Submit Rental Application"}
                      </span>
                    </button>
                  </form>
                </div>
              </div>
            </>
          ) : (
            <div className="card nyumba-detail-card">
              <div className="card-body p-4">
                <h5 className="fw-bold mb-2">House Hunter Actions Only</h5>
                <p className="small nyumba-subcopy mb-0">
                  Switch to a House Hunter account to request viewings, shortlist units, or apply for rentals.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}