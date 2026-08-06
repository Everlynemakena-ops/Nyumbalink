import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext.jsx";
import { useToast } from "../ToastContext.jsx";
import LocationPicker from "../components/LocationPicker.jsx";
import AccountSettings from "../components/AccountSettings.jsx";
import {
  applyAsAgent,
  createListing,
  fetchInquiries,
  fetchMyListings,
  respondToInquiry,
  toggleListingActive,
} from "../api.js";

const EMPTY_FORM = {
  title: "",
  description: "",
  listing_type: "sale",
  property_type: "apartment",
  price: "",
  size_sqft: "",
  bedrooms: "",
  bathrooms: "",
  address: "",
  city: "",
  state: "",
  zip_code: "",
  latitude: "",
  longitude: "",
  contact_name: "",
  contact_phone: "",
  contact_email: "",
};

function ApplyForm() {
  const { refreshUser } = useAuth();
  const { showToast } = useToast();
  const [agencyName, setAgencyName] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const data = await applyAsAgent({ agency_name: agencyName.trim(), phone: phone.trim() });
      setSubmitted(data);
      await refreshUser();
    } catch {
      showToast("Could not submit your application. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="portal-empty">
        <h2>Application received</h2>
        <p className="muted">{submitted.message}</p>
      </div>
    );
  }

  return (
    <div className="portal-empty">
      <h2>Apply to become an agent</h2>
      <p className="muted">List properties and manage inquiries once an admin verifies your account.</p>
      <form className="portal-form portal-form--narrow" onSubmit={handleSubmit}>
        <label>Agency name</label>
        <input type="text" value={agencyName} onChange={(e) => setAgencyName(e.target.value)} placeholder="Optional" />
        <label>Phone</label>
        <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Optional" />
        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting ? "Submitting…" : "Apply"}
        </button>
      </form>
    </div>
  );
}

function ListingForm({ onCreated }) {
  const { showToast } = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [files, setFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const set = (key, value) => setForm({ ...form, [key]: value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const data = new FormData();
      Object.entries(form).forEach(([k, v]) => data.append(k, v));
      files.forEach((f) => data.append("images", f));
      const listing = await createListing(data);
      showToast(`"${listing.title}" is live.`);
      setForm(EMPTY_FORM);
      setFiles([]);
      onCreated();
    } catch (err) {
      const data = err?.response?.data;
      const msg = data ? Object.values(data).flat().join(" ") : "Could not create the listing.";
      showToast(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="portal-form" onSubmit={handleSubmit}>
      <div className="portal-form__grid">
        <div className="portal-form__field portal-form__field--wide">
          <label>Title</label>
          <input value={form.title} onChange={(e) => set("title", e.target.value)} required />
        </div>
        <div className="portal-form__field portal-form__field--wide">
          <label>Description</label>
          <textarea rows={3} value={form.description} onChange={(e) => set("description", e.target.value)} />
        </div>

        <div className="portal-form__field">
          <label>Listing type</label>
          <select value={form.listing_type} onChange={(e) => set("listing_type", e.target.value)}>
            <option value="sale">For Sale</option>
            <option value="rent">For Rent</option>
          </select>
        </div>
        <div className="portal-form__field">
          <label>Property type</label>
          <select value={form.property_type} onChange={(e) => set("property_type", e.target.value)}>
            <option value="apartment">Apartment</option>
            <option value="villa">Villa</option>
            <option value="house">House</option>
            <option value="commercial">Commercial</option>
            <option value="plot">Plot</option>
          </select>
        </div>

        <div className="portal-form__field">
          <label>Price (₹)</label>
          <input type="number" value={form.price} onChange={(e) => set("price", e.target.value)} required />
        </div>
        <div className="portal-form__field">
          <label>Size (sqft)</label>
          <input type="number" value={form.size_sqft} onChange={(e) => set("size_sqft", e.target.value)} required />
        </div>
        <div className="portal-form__field">
          <label>Bedrooms</label>
          <input type="number" value={form.bedrooms} onChange={(e) => set("bedrooms", e.target.value)} />
        </div>
        <div className="portal-form__field">
          <label>Bathrooms</label>
          <input type="number" value={form.bathrooms} onChange={(e) => set("bathrooms", e.target.value)} />
        </div>

        <div className="portal-form__field portal-form__field--wide">
          <label>Address</label>
          <input value={form.address} onChange={(e) => set("address", e.target.value)} required />
        </div>
        <div className="portal-form__field">
          <label>City</label>
          <input value={form.city} onChange={(e) => set("city", e.target.value)} required />
        </div>
        <div className="portal-form__field">
          <label>State</label>
          <input value={form.state} onChange={(e) => set("state", e.target.value)} />
        </div>
        <div className="portal-form__field">
          <label>ZIP</label>
          <input value={form.zip_code} onChange={(e) => set("zip_code", e.target.value)} />
        </div>
        <div className="portal-form__field portal-form__field--wide">
          <label>Location</label>
          <LocationPicker
            latitude={form.latitude}
            longitude={form.longitude}
            onPick={(lat, lng) => setForm((f) => ({ ...f, latitude: lat.toFixed(6), longitude: lng.toFixed(6) }))}
          />
        </div>
        <div className="portal-form__field">
          <label>Latitude</label>
          <input type="number" step="any" value={form.latitude} onChange={(e) => set("latitude", e.target.value)} required />
        </div>
        <div className="portal-form__field">
          <label>Longitude</label>
          <input type="number" step="any" value={form.longitude} onChange={(e) => set("longitude", e.target.value)} required />
        </div>

        <div className="portal-form__field">
          <label>Contact name</label>
          <input value={form.contact_name} onChange={(e) => set("contact_name", e.target.value)} />
        </div>
        <div className="portal-form__field">
          <label>Contact phone</label>
          <input value={form.contact_phone} onChange={(e) => set("contact_phone", e.target.value)} />
        </div>
        <div className="portal-form__field portal-form__field--wide">
          <label>Contact email</label>
          <input type="email" value={form.contact_email} onChange={(e) => set("contact_email", e.target.value)} />
        </div>

        <div className="portal-form__field portal-form__field--wide">
          <label>Photos</label>
          <input type="file" accept="image/*" multiple onChange={(e) => setFiles(Array.from(e.target.files))} />
          {files.length > 0 && <p className="muted">{files.length} photo(s) selected</p>}
        </div>
      </div>

      <button type="submit" className="btn-primary" disabled={submitting}>
        {submitting ? "Publishing…" : "Publish listing"}
      </button>
    </form>
  );
}

function InquiriesPanel() {
  const { showToast } = useToast();
  const [inquiries, setInquiries] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    fetchInquiries()
      .then((data) => setInquiries(data.results || data))
      .catch(() => setInquiries([]))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const handleRespond = async (id) => {
    const text = (drafts[id] || "").trim();
    if (!text) return;
    try {
      await respondToInquiry(id, text);
      showToast("Response sent.");
      load();
    } catch {
      showToast("Could not send your response.");
    }
  };

  if (loading) return null;
  if (!inquiries.length) return <p className="muted">No inquiries yet.</p>;

  return (
    <div className="inquiry-list">
      {inquiries.map((i) => (
        <div key={i.id} className="inquiry-card">
          <div className="inquiry-card__head">
            <strong>{i.property_title}</strong>
            <span className="muted">{i.sender_name}</span>
          </div>
          <p>{i.message}</p>
          {i.agent_response ? (
            <p className="inquiry-card__response">
              <strong>You replied:</strong> {i.agent_response}
            </p>
          ) : (
            <div className="inquiry-card__reply">
              <input
                type="text"
                placeholder="Write a reply…"
                value={drafts[i.id] || ""}
                onChange={(e) => setDrafts({ ...drafts, [i.id]: e.target.value })}
              />
              <button className="btn-secondary" onClick={() => handleRespond(i.id)}>
                Reply
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function Dashboard() {
  const { showToast } = useToast();
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const load = () => {
    setLoading(true);
    fetchMyListings()
      .then(setListings)
      .catch(() => setListings([]))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const handleToggle = async (id) => {
    try {
      await toggleListingActive(id);
      load();
    } catch {
      showToast("Could not update that listing.");
    }
  };

  return (
    <div className="portal-dashboard">
      <div className="portal-dashboard__head">
        <h1>Agent portal</h1>
        <button className="btn-primary" onClick={() => setShowForm(!showForm)}>
          {showForm ? "Cancel" : "+ New listing"}
        </button>
      </div>

      {showForm && (
        <ListingForm
          onCreated={() => {
            setShowForm(false);
            load();
          }}
        />
      )}

      <h2 className="portal-section-title">My listings</h2>
      {loading ? (
        <p className="muted">Loading…</p>
      ) : !listings.length ? (
        <p className="muted">You haven't published any listings yet.</p>
      ) : (
        <div className="agent-listing-grid">
          {listings.map((l) => (
            <div key={l.id} className="agent-listing-card">
              <div className="agent-listing-card__image">
                {l.thumbnail ? <img src={l.thumbnail} alt={l.title} /> : <div className="agent-listing-card__placeholder">No photo</div>}
                {!l.is_active && <span className="badge badge--inactive">Inactive</span>}
              </div>
              <div className="agent-listing-card__body">
                <Link to={`/properties/${l.id}`}>{l.title}</Link>
                <p className="muted">
                  ₹{Number(l.price).toLocaleString()} · {l.city} · {l.inquiry_count} inquir{l.inquiry_count === 1 ? "y" : "ies"}
                </p>
                <button className="btn-secondary" onClick={() => handleToggle(l.id)}>
                  {l.is_active ? "Deactivate" : "Reactivate"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <h2 className="portal-section-title">Inquiries</h2>
      <InquiriesPanel />

      <h2 className="portal-section-title">Account settings</h2>
      <AccountSettings />
    </div>
  );
}

export default function AgentPortalPage() {
  const { user, loading } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      showToast("Log in to access the agent portal.", {
        actionLabel: "Log in",
        onAction: () => navigate("/login"),
      });
      navigate("/login");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading]);

  if (loading || !user) return null;

  if (!user.is_agent) return <ApplyForm />;

  if (!user.agent_profile?.is_verified) {
    return (
      <div className="portal-empty">
        <h2>Application pending</h2>
        <p className="muted">
          Your agent account is awaiting admin verification. You'll get access to the portal once it's approved.
        </p>
      </div>
    );
  }

  return <Dashboard />;
}
