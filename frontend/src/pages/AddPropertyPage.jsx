import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import apiClient, { extractErrorMessage } from "../api";
import { useAuth } from "../AuthContext.jsx";
import { useTheme } from "./Theme.jsx";
import LocationPicker from "../components/LocationPicker";

const COMMON_AMENITIES = ["Water", "Parking", "Security", "Wi-Fi", "Balcony"];
const DEFAULT_LISTING_FEE = 500;

function formatLocationLabel(loc) {
  if (!loc) return "";
  if (loc.display_name) return loc.display_name;
  const parts = [loc.estate_or_area, loc.town_or_subcounty, loc.county].filter(
    Boolean
  );
  return parts.length > 0 ? parts.join(", ") : loc.name || String(loc.id);
}

function toNullableNumber(val) {
  if (val === "" || val === null || val === undefined) return null;
  const parsed = Number(val);
  return Number.isNaN(parsed) ? null : parsed;
}

function formatBackendError(err, fallbackMessage) {
  const data = err?.response?.data;
  if (!data) {
    return extractErrorMessage(err, fallbackMessage);
  }
  if (typeof data === "string") {
    return data;
  }
  if (typeof data === "object") {
    const pieces = Object.entries(data).map(([field, messages]) => {
      const text = Array.isArray(messages)
        ? messages.join(", ")
        : typeof messages === "object"
        ? JSON.stringify(messages)
        : String(messages);
      return `${field}: ${text}`;
    });
    if (pieces.length > 0) {
      return pieces.join(" | ");
    }
  }
  return extractErrorMessage(err, fallbackMessage);
}

export default function AddPropertyPage() {
  const { isAuthenticated, isLandlord, user } = useAuth();
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const navigate = useNavigate();

  const [locations, setLocations] = useState([]);
  const [loadingLocs, setLoadingLocs] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [payingFee, setPayingFee] = useState(false);
  const [submittingKyc, setSubmittingKyc] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  const [propertyImages, setPropertyImages] = useState([]);
  const [imagePreviews, setImagePreviews] = useState([]);

  const [verification, setVerification] = useState(null);
  const [isVerifiedUser, setIsVerifiedUser] = useState(
    Boolean(user?.is_verified || user?.verification_status === "approved")
  );
  const [showKycForm, setShowKycForm] = useState(false);

  const [kycForm, setKycForm] = useState({
    national_id_number: "",
    authority_declaration: true,
    authority_notes: "",
    earb_registration_number: "",
    earb_certificate_serial: "",
    id_document: null,
    ownership_document: null,
    earb_certificate_doc: null,
  });

  const [createdProperty, setCreatedProperty] = useState(null);
  const [paymentForm, setPaymentForm] = useState({
    payment_method: "mpesa",
    phone_number: user?.phone_number || "",
    reference_code: "",
  });

  const [form, setForm] = useState({
    location: "",
    title: "",
    description: "",
    property_type: "bedsitter",
    bedrooms: 1,
    bathrooms: 1,
    monthly_rent: "",
    deposit_amount: "",
    amenities: ["Water", "Security"],
    address_notes: "",
    latitude: "",
    longitude: "",
    status: "available",
  });

  const loadLocations = useCallback(async () => {
    setLoadingLocs(true);
    try {
      const res = await apiClient.get("/locations/");
      const rawData = res?.data;
      const list = Array.isArray(rawData)
        ? rawData
        : Array.isArray(rawData?.results)
        ? rawData.results
        : [];
      setLocations(list);
      if (list.length > 0) {
        setForm((prev) =>
          prev.location ? prev : { ...prev, location: String(list[0].id) }
        );
      } else {
        setError(
          "No locations were returned from /api/locations/. Please ensure locations exist in the database."
        );
      }
    } catch (err) {
      setLocations([]);
      setError(
        formatBackendError(
          err,
          "Could not load locations from /api/locations/."
        )
      );
    } finally {
      setLoadingLocs(false);
    }
  }, []);

  const loadVerificationStatus = useCallback(async () => {
    try {
      const meRes = await apiClient.get("/auth/me/");
      const verifiedNow = Boolean(
        meRes.data?.is_verified || meRes.data?.verification_status === "approved"
      );
      setIsVerifiedUser(verifiedNow);
      if (meRes.data?.phone_number) {
        setPaymentForm((prev) => ({
          ...prev,
          phone_number: prev.phone_number || meRes.data.phone_number,
        }));
      }
    } catch {
      setIsVerifiedUser(
        Boolean(user?.is_verified || user?.verification_status === "approved")
      );
    }

    try {
      const verRes = await apiClient.get("/verification/");
      const latestSub = Array.isArray(verRes.data)
        ? verRes.data[0] || null
        : verRes.data;
      setVerification(latestSub);
      if (latestSub) {
        setKycForm((prev) => ({
          ...prev,
          national_id_number:
            latestSub.national_id_number || prev.national_id_number,
          authority_declaration:
            latestSub.authority_declaration ?? prev.authority_declaration,
          authority_notes: latestSub.authority_notes || prev.authority_notes,
          earb_registration_number:
            latestSub.earb_registration_number ||
            prev.earb_registration_number,
          earb_certificate_serial:
            latestSub.earb_certificate_serial ||
            prev.earb_certificate_serial,
        }));
        if (latestSub.status === "approved") {
          setIsVerifiedUser(true);
        }
      }
    } catch (err) {
      if (err?.response?.status !== 404) {
        // Non-404 errors are non-blocking here
      }
    }
  }, [user]);

  useEffect(() => {
    if (isAuthenticated && isLandlord) {
      loadLocations();
      loadVerificationStatus();
    } else {
      setLoadingLocs(false);
    }
  }, [isAuthenticated, isLandlord, loadLocations, loadVerificationStatus]);

  useEffect(() => {
    return () => {
      imagePreviews.forEach((item) => URL.revokeObjectURL(item.url));
    };
  }, [imagePreviews]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handlePropertyImagesChange = (e) => {
    const selectedFiles = Array.from(e.target.files || []).filter((file) =>
      file.type.startsWith("image/")
    );
    if (selectedFiles.length === 0) return;

    const newPreviews = selectedFiles.map((file, idx) => ({
      id: `${file.name}-${file.size}-${Date.now()}-${idx}`,
      url: URL.createObjectURL(file),
      name: file.name,
    }));

    setPropertyImages((prev) => [...prev, ...selectedFiles]);
    setImagePreviews((prev) => [...prev, ...newPreviews]);
    e.target.value = "";
  };

  const handleRemovePropertyImage = (indexToRemove) => {
    setPropertyImages((prev) =>
      prev.filter((_, idx) => idx !== indexToRemove)
    );
    setImagePreviews((prev) => {
      const target = prev[indexToRemove];
      if (target?.url) {
        URL.revokeObjectURL(target.url);
      }
      return prev.filter((_, idx) => idx !== indexToRemove);
    });
  };

  const clearPropertyImages = () => {
    imagePreviews.forEach((item) => URL.revokeObjectURL(item.url));
    setPropertyImages([]);
    setImagePreviews([]);
  };

  const handleLocationPick = useCallback((lat, lng) => {
    setForm((prev) => ({
      ...prev,
      latitude: lat,
      longitude: lng,
    }));
  }, []);

  const toggleAmenity = (amenity) => {
    setForm((prev) => ({
      ...prev,
      amenities: prev.amenities.includes(amenity)
        ? prev.amenities.filter((a) => a !== amenity)
        : [...prev.amenities, amenity],
    }));
  };

  const handleKycFieldChange = (e) => {
    const { name, value, type, checked, files } = e.target;
    if (type === "file") {
      setKycForm((prev) => ({ ...prev, [name]: files?.[0] || null }));
    } else if (type === "checkbox") {
      setKycForm((prev) => ({ ...prev, [name]: checked }));
    } else {
      setKycForm((prev) => ({ ...prev, [name]: value }));
    }
  };

  const handleKycSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setFeedback("");
    setSubmittingKyc(true);

    try {
      const fd = new FormData();
      fd.append("national_id_number", kycForm.national_id_number.trim());
      fd.append(
        "authority_declaration",
        kycForm.authority_declaration ? "true" : "false"
      );
      if (kycForm.authority_notes.trim()) {
        fd.append("authority_notes", kycForm.authority_notes.trim());
      }
      if (kycForm.earb_registration_number.trim()) {
        fd.append(
          "earb_registration_number",
          kycForm.earb_registration_number.trim()
        );
      }
      if (kycForm.earb_certificate_serial.trim()) {
        fd.append(
          "earb_certificate_serial",
          kycForm.earb_certificate_serial.trim()
        );
      }
      if (kycForm.id_document) {
        fd.append("id_document", kycForm.id_document);
      }
      if (kycForm.ownership_document) {
        fd.append("ownership_document", kycForm.ownership_document);
      }
      if (kycForm.earb_certificate_doc) {
        fd.append("earb_certificate_doc", kycForm.earb_certificate_doc);
      }

      const method = verification?.id ? "put" : "post";
      const res = await apiClient[method]("/verification/", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setVerification(res.data);
      setShowKycForm(false);
      setFeedback(
        "Verification credentials submitted. Once approved and listing fee is paid, your listing can go live."
      );
    } catch (err) {
      setError(
        formatBackendError(err, "Could not submit verification credentials.")
      );
    } finally {
      setSubmittingKyc(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setFeedback("");

    if (!form.location) {
      setError("Please select a valid location first.");
      return;
    }

    const trimmedNotes = form.address_notes.trim().slice(0, 255);
    const latNum = toNullableNumber(form.latitude);
    const lngNum = toNullableNumber(form.longitude);
    const depositNum =
      form.deposit_amount === "" ? 0 : Number(form.deposit_amount);

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("location", String(Number(form.location)));
      fd.append("title", form.title.trim());
      fd.append("description", form.description.trim());
      fd.append("property_type", form.property_type);
      fd.append("bedrooms", String(Number(form.bedrooms) || 0));
      fd.append("bathrooms", String(Number(form.bathrooms) || 0));
      fd.append("monthly_rent", String(Number(form.monthly_rent)));
      fd.append("deposit_amount", String(depositNum));
      fd.append("amenities", JSON.stringify(form.amenities));
      fd.append("address_notes", trimmedNotes);
      if (latNum !== null) {
        fd.append("latitude", String(latNum));
      }
      if (lngNum !== null) {
        fd.append("longitude", String(lngNum));
      }
      fd.append("status", form.status);

      propertyImages.forEach((file) => {
        fd.append("uploaded_images", file);
      });

      const res = await apiClient.post("/properties/", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const savedProp = res.data;
      setCreatedProperty(savedProp);
      clearPropertyImages();

      if (savedProp.status === "available" && savedProp.listing_fee_paid) {
        navigate("/landlord/dashboard");
        return;
      }

      const feeAmt = Number(savedProp.listing_fee_amount || DEFAULT_LISTING_FEE);
      if (!savedProp.listing_fee_paid && !isVerifiedUser) {
        setFeedback(
          `Listing saved as Inactive. Complete credential verification and pay the KES ${feeAmt.toLocaleString()} listing fee below to publish live.`
        );
      } else if (!savedProp.listing_fee_paid) {
        setFeedback(
          `Listing saved. Complete the KES ${feeAmt.toLocaleString()} listing fee payment below to publish live.`
        );
      } else {
        setFeedback(
          "Listing saved. Awaiting credential verification approval before going live."
        );
      }
    } catch (err) {
      setError(formatBackendError(err, "Could not create property."));
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayListingFee = async (e) => {
    e.preventDefault();
    if (!createdProperty?.id) return;
    setError("");
    setFeedback("");

    if (!paymentForm.reference_code.trim()) {
      setError("Please enter an M-Pesa transaction code or payment reference.");
      return;
    }

    setPayingFee(true);
    try {
      const res = await apiClient.post(
        `/properties/${createdProperty.id}/pay_listing_fee/`,
        {
          payment_method: paymentForm.payment_method,
          phone_number: paymentForm.phone_number.trim(),
          reference_code: paymentForm.reference_code.trim().toUpperCase(),
          publish_now: true,
        }
      );

      const updatedProp = res.data?.property || createdProperty;
      setCreatedProperty(updatedProp);

      if (res.data?.published || updatedProp.status === "available") {
        setFeedback(
          res.data?.detail ||
            "Listing fee paid and property is now live for house hunters."
        );
        navigate("/landlord/dashboard");
      } else {
        setFeedback(
          res.data?.detail ||
            "Listing fee payment recorded. Complete credential verification to publish live."
        );
      }
    } catch (err) {
      setError(
        formatBackendError(err, "Could not record listing fee payment.")
      );
    } finally {
      setPayingFee(false);
    }
  };

  const effectiveFeeAmount = Number(
    createdProperty?.listing_fee_amount ?? DEFAULT_LISTING_FEE
  );
  const feePaid = Boolean(createdProperty?.listing_fee_paid);
  const kycStatusLabel = isVerifiedUser
    ? "Approved"
    : verification?.status === "rejected"
    ? "Rejected"
    : verification
    ? "Pending Review"
    : "Unsubmitted";

  const pageClass = `nyumba-add-prop-page py-3 py-lg-4 ${
    isDark ? "nyumba-add-prop-page--dark" : "nyumba-add-prop-page--light"
  }`;

  const themeStyles = (
    <style>{`
      .nyumba-add-prop-page {
        --nyumba-mulberry: #882d52;
        --nyumba-mulberry-dark: #6c2140;
        --nyumba-mulberry-light: #a33b67;
        --nyumba-mulberry-rgb: 136, 45, 82;
        min-height: 100%;
        background-color: var(--page-bg);
        color: var(--nyumba-text);
      }
      .nyumba-add-prop-page--light {
        --page-bg: #fffdfd;
        --surface-card: #ffffff;
        --surface-subtle: #fcfafb;
        --surface-btn-secondary: #f9f6f8;
        --border-input: #dfd2d9;
        --nyumba-text: #0f172a;
        --nyumba-text-soft: #334155;
        --placeholder-color: #475569;
        --eyebrow-bg: rgba(136, 45, 82, 0.08);
        --eyebrow-border: rgba(136, 45, 82, 0.22);
        --amenity-active-bg: rgba(136, 45, 82, 0.14);
      }
      .nyumba-add-prop-page--dark {
        --page-bg: #111114;
        --surface-card: #18181b;
        --surface-subtle: #222226;
        --surface-btn-secondary: #222226;
        --border-input: #475569;
        --nyumba-text: #f8fafc;
        --nyumba-text-soft: #cbd5e1;
        --placeholder-color: #94a3b8;
        --eyebrow-bg: rgba(253, 164, 175, 0.14);
        --eyebrow-border: rgba(253, 164, 175, 0.35);
        --amenity-active-bg: rgba(253, 164, 175, 0.22);
      }
      .nyumba-add-prop-page h1,
      .nyumba-add-prop-page h2,
      .nyumba-add-prop-page h3,
      .nyumba-add-prop-page h4,
      .nyumba-add-prop-page h5,
      .nyumba-add-prop-page p,
      .nyumba-add-prop-page label,
      .nyumba-add-prop-page span:not(.badge),
      .nyumba-add-prop-page a:not(.btn),
      .nyumba-add-prop-page strong {
        color: var(--nyumba-text);
      }
      .nyumba-add-prop-page a:hover,
      .nyumba-add-prop-page a:focus,
      .nyumba-add-prop-page button:hover,
      .nyumba-add-prop-page button:focus,
      .nyumba-add-prop-page .btn:hover,
      .nyumba-add-prop-page .btn:focus,
      .nyumba-add-prop-page .btn:active {
        transform: none !important;
        filter: none !important;
        opacity: 1 !important;
      }
      .nyumba-subcopy {
        color: var(--nyumba-text-soft) !important;
      }
      .nyumba-section-eyebrow {
        display: inline-flex;
        align-items: center;
        gap: 0.45rem;
        padding: 0.3rem 0.78rem;
        border-radius: 999px;
        background-color: var(--eyebrow-bg);
        border: 1px solid var(--eyebrow-border);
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
        background: var(--surface-card) !important;
        border-radius: 1.15rem;
        border: 1px solid rgba(var(--nyumba-mulberry-rgb), 0.22) !important;
        box-shadow: 0 12px 28px -16px rgba(0, 0, 0, 0.35);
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
        height: 3px;
        background: linear-gradient(90deg, var(--nyumba-mulberry), var(--nyumba-mulberry-light));
      }
      .nyumba-primary-btn,
      .nyumba-primary-btn:hover,
      .nyumba-primary-btn:focus,
      .nyumba-primary-btn:active {
        background: linear-gradient(135deg, var(--nyumba-mulberry-light) 0%, var(--nyumba-mulberry) 100%) !important;
        border: none !important;
        color: #ffffff !important;
        border-radius: 0.7rem;
        font-weight: 600;
        padding: 0.56rem 1.1rem;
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
        background-color: var(--surface-btn-secondary) !important;
        border: 1px solid var(--border-input) !important;
        color: var(--nyumba-text) !important;
        border-radius: 0.7rem;
        font-weight: 600;
        padding: 0.45rem 0.88rem;
      }
      .nyumba-amenity-btn,
      .nyumba-amenity-btn:hover,
      .nyumba-amenity-btn:focus,
      .nyumba-amenity-btn:active {
        background-color: var(--surface-subtle) !important;
        border: 1px solid var(--border-input) !important;
        color: var(--nyumba-text) !important;
        border-radius: 999px;
        font-size: 0.82rem;
        font-weight: 600;
        padding: 0.36rem 0.85rem;
      }
      .nyumba-amenity-btn.active,
      .nyumba-amenity-btn.active:hover,
      .nyumba-amenity-btn.active:focus,
      .nyumba-amenity-btn.active:active {
        background-color: var(--amenity-active-bg) !important;
        border: 1px solid var(--nyumba-mulberry-light) !important;
        color: var(--nyumba-text) !important;
        font-weight: 700;
      }
      .nyumba-input,
      .nyumba-select {
        border-radius: 0.72rem;
        border-color: var(--border-input) !important;
        background-color: var(--surface-subtle) !important;
        color: var(--nyumba-text) !important;
        font-size: 0.9rem;
        padding: 0.56rem 0.8rem;
      }
      .nyumba-input::placeholder {
        color: var(--placeholder-color);
        opacity: 0.9;
      }
      .nyumba-input:focus,
      .nyumba-select:focus {
        background-color: var(--surface-card) !important;
        color: var(--nyumba-text) !important;
        border-color: var(--nyumba-mulberry-light) !important;
        box-shadow: 0 0 0 0.2rem rgba(var(--nyumba-mulberry-rgb), 0.2);
      }
      .nyumba-bright-feedback {
        background: linear-gradient(135deg, #ecfdf5 0%, #a7f3d0 100%) !important;
        border: 2px solid #10b981 !important;
        border-left: 6px solid #059669 !important;
        border-radius: 0.9rem;
        padding: 0.9rem 1.15rem;
        box-shadow: 0 10px 24px -10px rgba(16, 185, 129, 0.45);
        color: #0f172a !important;
      }
      .nyumba-bright-feedback span {
        color: #0f172a !important;
        font-weight: 700;
        font-size: 0.95rem;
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
        color: #0f172a !important;
        font-weight: 700;
      }
      .nyumba-gate-box {
        background-color: var(--surface-subtle);
        border: 1px solid var(--border-input);
        border-radius: 0.9rem;
        padding: 1rem 1.15rem;
      }
      .nyumba-photo-preview-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
        gap: 0.75rem;
        margin-top: 0.75rem;
      }
      .nyumba-photo-thumb-card {
        position: relative;
        border-radius: 0.75rem;
        overflow: hidden;
        border: 1px solid var(--border-input);
        background-color: var(--surface-subtle);
        aspect-ratio: 4 / 3;
      }
      .nyumba-photo-thumb-card img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
      .nyumba-photo-remove-btn,
      .nyumba-photo-remove-btn:hover,
      .nyumba-photo-remove-btn:focus {
        position: absolute;
        top: 0.35rem;
        right: 0.35rem;
        width: 24px;
        height: 24px;
        border-radius: 50%;
        border: none;
        background-color: rgba(15, 23, 42, 0.85) !important;
        color: #ffffff !important;
        font-size: 0.85rem;
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .nyumba-photo-primary-tag {
        position: absolute;
        bottom: 0.35rem;
        left: 0.35rem;
        font-size: 0.68rem;
        font-weight: 700;
        padding: 0.14rem 0.45rem;
        border-radius: 999px;
        background-color: rgba(136, 45, 82, 0.92);
        color: #ffffff !important;
      }
    `}</style>
  );

  if (!isAuthenticated || !isLandlord) {
    return (
      <div className={pageClass}>
        {themeStyles}
        <div className="container py-5">
          <div className="row justify-content-center">
            <div className="col-md-7 col-lg-5">
              <div className="card nyumba-panel-card">
                <div className="card-body p-4 p-sm-5 text-center">
                  <h4 className="fw-bold mb-2">Landlord Account Required</h4>
                  <p
                    className="small nyumba-subcopy mb-4"
                    style={{ lineHeight: 1.6 }}
                  >
                    Sign in with a landlord account to list a new property.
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
      <div className="container">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div>
            <span className="nyumba-section-eyebrow mb-1">
              <span className="nyumba-eyebrow-dot" aria-hidden="true" />
              <span>New Listing</span>
            </span>
            <h1 className="h3 fw-bold mb-1">List a New Property</h1>
            <p className="small nyumba-subcopy mb-0">
              Verify your credentials, pay the listing fee, and publish your
              rental unit.
            </p>
          </div>
          <Link to="/landlord/dashboard" className="btn nyumba-outline-btn btn-sm">
            <span>&larr; Back to Dashboard</span>
          </Link>
        </div>

        {/* Credential Verification & Listing Fee Readiness Card */}
        <div className="card nyumba-panel-card mb-4">
          <div className="card-body p-4">
            <div className="d-flex flex-wrap justify-content-between align-items-start gap-3">
              <div>
                <h2 className="h6 fw-bold mb-1">
                  Landlord Credentials &amp; Listing Fee Requirements
                </h2>
                <p className="small nyumba-subcopy mb-2">
                  To go live for house hunters, your ownership/agent
                  credentials must be approved and the listing fee (default KES{" "}
                  {effectiveFeeAmount.toLocaleString()}) paid.
                </p>
                <div className="d-flex flex-wrap gap-2 small">
                  <span
                    className={`badge ${
                      isDark ? "bg-light text-dark" : "bg-dark text-white"
                    }`}
                  >
                    Credentials: {kycStatusLabel}
                  </span>
                  <span
                    className={`badge ${
                      isDark ? "bg-light text-dark" : "bg-dark text-white"
                    }`}
                  >
                    Listing Fee: KES {effectiveFeeAmount.toLocaleString()} (
                    {feePaid ? "Paid" : "Unpaid"})
                  </span>
                </div>
                {verification?.admin_note && !isVerifiedUser && (
                  <p className="small nyumba-subcopy mt-2 mb-0 fw-semibold">
                    Reviewer Note: {verification.admin_note}
                  </p>
                )}
              </div>

              {!isVerifiedUser && (
                <button
                  type="button"
                  className="btn nyumba-outline-btn btn-sm"
                  onClick={() => setShowKycForm((prev) => !prev)}
                >
                  <span>
                    {showKycForm
                      ? "Hide Credentials Form"
                      : verification
                      ? "Update Credentials"
                      : "Submit Credentials"}
                  </span>
                </button>
              )}
            </div>

            {!isVerifiedUser && showKycForm && (
              <form onSubmit={handleKycSubmit} className="nyumba-gate-box mt-3">
                <div className="row g-3">
                  <div className="col-md-6">
                    <label
                      htmlFor="national_id_number"
                      className="form-label small fw-bold"
                    >
                      National ID / Passport / Reg No.
                    </label>
                    <input
                      id="national_id_number"
                      name="national_id_number"
                      type="text"
                      className="form-control nyumba-input"
                      value={kycForm.national_id_number}
                      onChange={handleKycFieldChange}
                      required
                    />
                  </div>

                  <div className="col-md-6">
                    <label
                      htmlFor="authority_notes"
                      className="form-label small fw-bold"
                    >
                      Ownership / Mandate Reference
                    </label>
                    <input
                      id="authority_notes"
                      name="authority_notes"
                      type="text"
                      className="form-control nyumba-input"
                      placeholder="Title/LR no., utility account, or owner authority"
                      value={kycForm.authority_notes}
                      onChange={handleKycFieldChange}
                    />
                  </div>

                  <div className="col-md-6">
                    <label
                      htmlFor="id_document"
                      className="form-label small fw-bold"
                    >
                      ID Document Scan / Photo
                    </label>
                    <input
                      id="id_document"
                      name="id_document"
                      type="file"
                      accept="image/*,.pdf"
                      className="form-control nyumba-input"
                      onChange={handleKycFieldChange}
                      required={!verification?.id}
                    />
                  </div>

                  <div className="col-md-6">
                    <label
                      htmlFor="ownership_document"
                      className="form-label small fw-bold"
                    >
                      Proof of Ownership / Authority Doc
                    </label>
                    <input
                      id="ownership_document"
                      name="ownership_document"
                      type="file"
                      accept="image/*,.pdf"
                      className="form-control nyumba-input"
                      onChange={handleKycFieldChange}
                      required={!verification?.id}
                    />
                  </div>

                  <div className="col-12">
                    <div className="form-check">
                      <input
                        id="authority_declaration"
                        name="authority_declaration"
                        type="checkbox"
                        className="form-check-input"
                        checked={kycForm.authority_declaration}
                        onChange={handleKycFieldChange}
                        required
                      />
                      <label
                        htmlFor="authority_declaration"
                        className="form-check-label small fw-semibold"
                      >
                        I declare that these credentials are authentic and I am
                        legally authorized to list this property.
                      </label>
                    </div>
                  </div>
                </div>

                <div className="mt-3">
                  <button
                    type="submit"
                    className="btn nyumba-primary-btn btn-sm"
                    disabled={submittingKyc}
                  >
                    <span>
                      {submittingKyc
                        ? "Submitting Credentials..."
                        : "Submit Verification Credentials"}
                    </span>
                  </button>
                </div>
              </form>
            )}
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

        {/* Listing Fee Payment Panel once a listing is created */}
        {createdProperty && !feePaid && (
          <div className="card nyumba-panel-card mb-4">
            <div className="card-body p-4">
              <h2 className="h6 fw-bold mb-1">
                Pay Listing Fee — KES {effectiveFeeAmount.toLocaleString()}
              </h2>
              <p className="small nyumba-subcopy mb-3">
                Listing: <strong>{createdProperty.title}</strong>. Enter your
                M-Pesa / payment confirmation reference to mark the listing fee
                paid.
              </p>
              <form
                onSubmit={handlePayListingFee}
                className="row g-3 align-items-end"
              >
                <div className="col-md-3">
                  <label
                    htmlFor="payment_method"
                    className="form-label small fw-bold"
                  >
                    Payment Method
                  </label>
                  <select
                    id="payment_method"
                    className="form-select nyumba-select"
                    value={paymentForm.payment_method}
                    onChange={(e) =>
                      setPaymentForm((prev) => ({
                        ...prev,
                        payment_method: e.target.value,
                      }))
                    }
                  >
                    <option value="mpesa">M-Pesa</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="manual_verified">Manual / Confirmed</option>
                  </select>
                </div>
                <div className="col-md-4">
                  <label
                    htmlFor="phone_number"
                    className="form-label small fw-bold"
                  >
                    Payer Phone Number
                  </label>
                  <input
                    id="phone_number"
                    type="text"
                    className="form-control nyumba-input"
                    placeholder="07XXXXXXXX"
                    value={paymentForm.phone_number}
                    onChange={(e) =>
                      setPaymentForm((prev) => ({
                        ...prev,
                        phone_number: e.target.value,
                      }))
                    }
                  />
                </div>
                <div className="col-md-5">
                  <label
                    htmlFor="reference_code"
                    className="form-label small fw-bold"
                  >
                    M-Pesa / Transaction Code
                  </label>
                  <input
                    id="reference_code"
                    type="text"
                    className="form-control nyumba-input"
                    placeholder="e.g. TKL89ABCD1"
                    value={paymentForm.reference_code}
                    onChange={(e) =>
                      setPaymentForm((prev) => ({
                        ...prev,
                        reference_code: e.target.value,
                      }))
                    }
                    required
                  />
                </div>
                <div className="col-12 d-flex flex-wrap gap-2">
                  <button
                    type="submit"
                    className="btn nyumba-primary-btn"
                    disabled={payingFee}
                  >
                    <span>
                      {payingFee
                        ? "Confirming Payment..."
                        : `Confirm Listing Fee (KES ${effectiveFeeAmount.toLocaleString()})`}
                    </span>
                  </button>
                  <Link
                    to="/landlord/dashboard"
                    className="btn nyumba-outline-btn"
                  >
                    <span>Go to Dashboard</span>
                  </Link>
                </div>
              </form>
            </div>
          </div>
        )}

        <div className="card nyumba-panel-card">
          <div className="card-body p-4 p-sm-5">
            <h2 className="h5 fw-bold mb-3">Property Information</h2>

            <form onSubmit={handleSubmit}>
              <div className="row g-3">
                <div className="col-md-6">
                  <label htmlFor="location" className="form-label small fw-bold">
                    Location / Neighborhood
                  </label>
                  <select
                    id="location"
                    name="location"
                    className="form-select nyumba-select"
                    value={form.location}
                    onChange={handleChange}
                    disabled={loadingLocs || locations.length === 0}
                    required
                  >
                    {loadingLocs ? (
                      <option value="">Loading locations...</option>
                    ) : locations.length === 0 ? (
                      <option value="">No locations available</option>
                    ) : (
                      locations.map((loc, index) => {
                        const optValue = String(loc.id ?? index);
                        return (
                          <option key={optValue} value={optValue}>
                            {formatLocationLabel(loc)}
                          </option>
                        );
                      })
                    )}
                  </select>
                </div>

                <div className="col-md-6">
                  <label
                    htmlFor="property_type"
                    className="form-label small fw-bold"
                  >
                    Property Type
                  </label>
                  <select
                    id="property_type"
                    name="property_type"
                    className="form-select nyumba-select"
                    value={form.property_type}
                    onChange={handleChange}
                  >
                    <option value="bedsitter">Bedsitter</option>
                    <option value="studio">Studio</option>
                    <option value="1br">1 Bedroom</option>
                    <option value="2br">2 Bedrooms</option>
                    <option value="3br_plus">3+ Bedrooms</option>
                    <option value="maisonette">Maisonette</option>
                  </select>
                </div>

                <div className="col-12">
                  <label htmlFor="title" className="form-label small fw-bold">
                    Listing Title
                  </label>
                  <input
                    id="title"
                    name="title"
                    type="text"
                    className="form-control nyumba-input"
                    placeholder="e.g. Spacious 1-Bedroom Apartment in Section 58, Nakuru"
                    value={form.title}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className="col-md-4">
                  <label htmlFor="bedrooms" className="form-label small fw-bold">
                    Bedrooms
                  </label>
                  <input
                    id="bedrooms"
                    name="bedrooms"
                    type="number"
                    min="0"
                    className="form-control nyumba-input"
                    value={form.bedrooms}
                    onChange={handleChange}
                  />
                </div>

                <div className="col-md-4">
                  <label htmlFor="bathrooms" className="form-label small fw-bold">
                    Bathrooms
                  </label>
                  <input
                    id="bathrooms"
                    name="bathrooms"
                    type="number"
                    min="0"
                    className="form-control nyumba-input"
                    value={form.bathrooms}
                    onChange={handleChange}
                  />
                </div>

                <div className="col-md-4">
                  <label htmlFor="status" className="form-label small fw-bold">
                    Initial Status
                  </label>
                  <select
                    id="status"
                    name="status"
                    className="form-select nyumba-select"
                    value={form.status}
                    onChange={handleChange}
                  >
                    <option value="available">Available</option>
                    <option value="inactive">Inactive / Draft</option>
                  </select>
                </div>

                <div className="col-md-6">
                  <label
                    htmlFor="monthly_rent"
                    className="form-label small fw-bold"
                  >
                    Monthly Rent (KES)
                  </label>
                  <input
                    id="monthly_rent"
                    name="monthly_rent"
                    type="number"
                    min="0"
                    step="any"
                    className="form-control nyumba-input"
                    placeholder="e.g. 15000"
                    value={form.monthly_rent}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className="col-md-6">
                  <label
                    htmlFor="deposit_amount"
                    className="form-label small fw-bold"
                  >
                    Deposit Amount (KES)
                  </label>
                  <input
                    id="deposit_amount"
                    name="deposit_amount"
                    type="number"
                    min="0"
                    step="any"
                    className="form-control nyumba-input"
                    placeholder="e.g. 15000"
                    value={form.deposit_amount}
                    onChange={handleChange}
                  />
                </div>

                <div className="col-12">
                  <label
                    htmlFor="property_images"
                    className="form-label small fw-bold"
                  >
                    Property Pictures (Select one or more photos)
                  </label>
                  <input
                    id="property_images"
                    name="uploaded_images"
                    type="file"
                    accept="image/*"
                    multiple
                    className="form-control nyumba-input"
                    onChange={handlePropertyImagesChange}
                  />
                  <small className="d-block nyumba-subcopy mt-1">
                    {propertyImages.length > 0
                      ? `${propertyImages.length} photo(s) selected. The first image will be used as the primary listing photo.`
                      : "Add clear photos of the living room, bedrooms, kitchen, or exterior."}
                  </small>

                  {imagePreviews.length > 0 && (
                    <div className="nyumba-photo-preview-grid">
                      {imagePreviews.map((item, idx) => (
                        <div
                          key={item.id}
                          className="nyumba-photo-thumb-card"
                          title={item.name}
                        >
                          <img src={item.url} alt={item.name} />
                          {idx === 0 && (
                            <span className="nyumba-photo-primary-tag">
                              Primary
                            </span>
                          )}
                          <button
                            type="button"
                            className="nyumba-photo-remove-btn"
                            aria-label={`Remove ${item.name}`}
                            onClick={() => handleRemovePropertyImage(idx)}
                          >
                            &times;
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="col-12">
                  <span className="d-block small fw-bold mb-2">Amenities</span>
                  <div className="d-flex flex-wrap gap-2">
                    {COMMON_AMENITIES.map((amenity) => {
                      const active = form.amenities.includes(amenity);
                      return (
                        <button
                          key={amenity}
                          type="button"
                          onClick={() => toggleAmenity(amenity)}
                          className={`btn nyumba-amenity-btn ${
                            active ? "active" : ""
                          }`}
                        >
                          {amenity}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="col-12">
                  <label
                    htmlFor="address_notes"
                    className="form-label small fw-bold"
                  >
                    Directions / Landmarks (max 255 characters)
                  </label>
                  <input
                    id="address_notes"
                    name="address_notes"
                    type="text"
                    maxLength={255}
                    className="form-control nyumba-input"
                    placeholder="Nearby bus stage, road, or landmark"
                    value={form.address_notes}
                    onChange={handleChange}
                  />
                </div>

                <div className="col-12">
                  <span className="d-block small fw-bold mb-1">
                    Pin Location on Map
                  </span>
                  <div className="nyumba-gate-box">
                    <LocationPicker
                      latitude={form.latitude}
                      longitude={form.longitude}
                      onPick={handleLocationPick}
                    />
                  </div>
                </div>

                <div className="col-12">
                  <label
                    htmlFor="description"
                    className="form-label small fw-bold"
                  >
                    Description
                  </label>
                  <textarea
                    id="description"
                    name="description"
                    rows="4"
                    className="form-control nyumba-input"
                    placeholder="Describe water reliability, security, parking, and nearby amenities..."
                    value={form.description}
                    onChange={handleChange}
                  />
                </div>

                <div className="col-12 d-flex flex-wrap justify-content-end gap-2 pt-2">
                  <Link
                    to="/landlord/dashboard"
                    className="btn nyumba-outline-btn"
                  >
                    <span>Cancel</span>
                  </Link>
                  <button
                    type="submit"
                    className="btn nyumba-primary-btn"
                    disabled={submitting || locations.length === 0}
                  >
                    <span>
                      {submitting ? "Saving Listing..." : "Save Property"}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}