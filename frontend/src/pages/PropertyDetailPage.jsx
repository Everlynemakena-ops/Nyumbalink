import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import MapView from "../components/MapView.jsx";
import PhotoCarousel from "../components/PhotoCarousel.jsx";
import {
  fetchPriceWatch,
  createPriceWatch,
  deletePriceWatch,
  deleteReview,
  fetchProperty,
  submitInquiry,
  submitReview,
  updateReview,
} from "../api.js";
import { isSaved, toggleSaved } from "../savedStorage.js";
import { useAuth } from "../AuthContext.jsx";
import { useToast } from "../ToastContext.jsx";

export default function PropertyDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [property, setProperty] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState(false);
  const [reviewForm, setReviewForm] = useState({ rating: 5, comment: "" });
  const [editingReviewId, setEditingReviewId] = useState(null);
  const [editForm, setEditForm] = useState({ rating: 5, comment: "" });
  const [submitting, setSubmitting] = useState(false);
  const [priceWatch, setPriceWatch] = useState(null);
  const [phone, setPhone] = useState("");
  const [watchSubmitting, setWatchSubmitting] = useState(false);
  const [inquiryForm, setInquiryForm] = useState({ sender_name: "", sender_email: "", sender_phone: "", message: "" });
  const [inquirySent, setInquirySent] = useState(false);
  const [inquirySubmitting, setInquirySubmitting] = useState(false);

  useEffect(() => {
    setLoading(true);
    fetchProperty(id)
      .then((data) => {
        setProperty(data);
        setSaved(isSaved(data.id));
      })
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!user || !property) return;
    fetchPriceWatch(property.id)
      .then((data) => {
        const results = data.results || data;
        setPriceWatch(results[0] || null);
      })
      .catch(() => {});
  }, [user, property]);

  const handleWatchToggle = async (e) => {
    e.preventDefault();
    if (!user) {
      showToast("Log in to get a text when the price drops.", {
        actionLabel: "Log in",
        onAction: () => navigate("/login"),
      });
      setTimeout(() => navigate("/login"), 1100);
      return;
    }
    if (priceWatch) {
      setWatchSubmitting(true);
      try {
        await deletePriceWatch(priceWatch.id);
        setPriceWatch(null);
        showToast("Price-drop alerts turned off for this property.");
      } catch {
        showToast("Could not turn off alerts. Please try again.");
      } finally {
        setWatchSubmitting(false);
      }
      return;
    }
    if (!phone.trim()) {
      showToast("Enter a phone number first.");
      return;
    }
    setWatchSubmitting(true);
    try {
      const watch = await createPriceWatch(property.id, phone.trim());
      setPriceWatch(watch);
      showToast("You'll get a text if the price drops.");
    } catch {
      showToast("Could not set up alerts. Please try again.");
    } finally {
      setWatchSubmitting(false);
    }
  };

  const handleSaveClick = () => {
    if (!user) {
      showToast("Log in to save properties.", {
        actionLabel: "Log in",
        onAction: () => navigate("/login"),
      });
      setTimeout(() => navigate("/login"), 1100);
      return;
    }
    toggleSaved(property.id);
    setSaved(!saved);
  };

  const handleInquirySubmit = async (e) => {
    e.preventDefault();
    if (!inquiryForm.sender_name.trim() || !inquiryForm.message.trim()) {
      showToast("Add your name and a message first.");
      return;
    }
    setInquirySubmitting(true);
    try {
      await submitInquiry({ property: property.id, ...inquiryForm });
      setInquirySent(true);
      showToast("Sent to the agent.");
    } catch {
      showToast("Could not send your message. Please try again.");
    } finally {
      setInquirySubmitting(false);
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const review = await submitReview(id, reviewForm);
      setProperty((p) => ({ ...p, reviews: [review, ...p.reviews] }));
      setReviewForm({ rating: 5, comment: "" });
    } catch {
      showToast("Could not submit your review. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const startEditingReview = (review) => {
    setEditingReviewId(review.id);
    setEditForm({ rating: review.rating, comment: review.comment });
  };

  const cancelEditingReview = () => setEditingReviewId(null);

  const handleReviewEditSave = async (reviewId) => {
    try {
      const updated = await updateReview(reviewId, editForm);
      setProperty((p) => ({
        ...p,
        reviews: p.reviews.map((r) => (r.id === reviewId ? updated : r)),
      }));
      setEditingReviewId(null);
      showToast("Review updated.");
    } catch {
      showToast("Could not update your review.");
    }
  };

  const handleReviewDelete = async (reviewId) => {
    try {
      await deleteReview(reviewId);
      setProperty((p) => ({ ...p, reviews: p.reviews.filter((r) => r.id !== reviewId) }));
      showToast("Review deleted.");
    } catch {
      showToast("Could not delete your review.");
    }
  };

  if (loading) return <div className="state-msg">Loading…</div>;
  if (!property) return <div className="state-msg">Property not found.</div>;

  return (
    <div className="detail-page">
      <Link to="/" className="back-link">
        ← Back to listings
      </Link>

      <PhotoCarousel images={property.images} />

      <div className="detail-page__body">
        <div className="detail-page__main">
          <div className="detail-page__heading">
            <div>
              <span className={`badge badge--inline badge--${property.listing_type}`}>
                {property.listing_type === "rent" ? "For Rent" : "For Sale"}
              </span>
              <h1>{property.title}</h1>
              <p className="muted">{property.address}, {property.city}</p>
            </div>
            <button
              className={`save-btn save-btn--large ${saved ? "saved" : ""}`}
              onClick={handleSaveClick}
            >
              {saved ? "♥ Saved" : "♡ Save"}
            </button>
          </div>

          <div className="stat-row">
            <div>
              <strong>₹{Number(property.price).toLocaleString()}</strong>
              <span>{property.listing_type === "rent" ? "per month" : "price"}</span>
            </div>
            <div>
              <strong>{property.size_sqft}</strong>
              <span>sqft</span>
            </div>
            <div>
              <strong>{property.bedrooms}</strong>
              <span>bedrooms</span>
            </div>
            <div>
              <strong>{property.bathrooms}</strong>
              <span>bathrooms</span>
            </div>
            {property.average_rating && (
              <div>
                <strong>★ {property.average_rating}</strong>
                <span>rating</span>
              </div>
            )}
          </div>

          <section>
            <h3>Description</h3>
            <p>{property.description}</p>
          </section>

          <section>
            <h3>Location & nearby amenities</h3>
            <MapView
              center={[property.latitude, property.longitude]}
              markers={[property]}
              amenities={property.nearby_amenities}
              zoom={14}
            />
            <div className="amenity-legend">
              {["school", "hospital", "park", "shopping", "transit"].map((c) => (
                <span key={c} className={`legend-dot legend-dot--${c}`}>{c}</span>
              ))}
            </div>
          </section>

          <section>
            <h3>Reviews ({property.reviews.length})</h3>
            {property.reviews.map((r) =>
              editingReviewId === r.id ? (
                <div key={r.id} className="review review--editing">
                  <select
                    value={editForm.rating}
                    onChange={(e) => setEditForm({ ...editForm, rating: Number(e.target.value) })}
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} star{n > 1 ? "s" : ""}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={editForm.comment}
                    onChange={(e) => setEditForm({ ...editForm, comment: e.target.value })}
                  />
                  <div className="review__actions">
                    <button className="btn-secondary" onClick={() => handleReviewEditSave(r.id)}>
                      Save
                    </button>
                    <button className="btn-secondary" onClick={cancelEditingReview}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div key={r.id} className="review">
                  <strong>{r.user_name || "Anonymous"}</strong> — {"★".repeat(r.rating)}
                  <p>{r.comment}</p>
                  {user?.id === r.user_id && (
                    <div className="review__actions">
                      <button className="review__link-btn" onClick={() => startEditingReview(r)}>
                        Edit
                      </button>
                      <button className="review__link-btn" onClick={() => handleReviewDelete(r.id)}>
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              )
            )}
            {user ? (
              <form className="review-form" onSubmit={handleReviewSubmit}>
                <select
                  value={reviewForm.rating}
                  onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} star{n > 1 ? "s" : ""}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Leave a comment..."
                  value={reviewForm.comment}
                  onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                />
                <button type="submit" disabled={submitting}>
                  {submitting ? "Posting…" : "Post review"}
                </button>
              </form>
            ) : (
              <p className="muted">
                <Link to="/login">Log in</Link> to leave a review.
              </p>
            )}
          </section>
        </div>

        <div className="detail-sidebar">
          <aside className="contact-card">
            <h3>Contact</h3>
            <p>{property.contact_name}</p>
            <p>{property.contact_phone}</p>
            <p>{property.contact_email}</p>

            {inquirySent ? (
              <p className="muted" style={{ marginTop: 12 }}>
                Message sent — the agent will get back to you.
              </p>
            ) : (
              <form className="inquiry-form" onSubmit={handleInquirySubmit}>
                <input
                  type="text"
                  placeholder="Your name"
                  value={inquiryForm.sender_name}
                  onChange={(e) => setInquiryForm({ ...inquiryForm, sender_name: e.target.value })}
                />
                <input
                  type="email"
                  placeholder="Email (optional)"
                  value={inquiryForm.sender_email}
                  onChange={(e) => setInquiryForm({ ...inquiryForm, sender_email: e.target.value })}
                />
                <input
                  type="tel"
                  placeholder="Phone (optional)"
                  value={inquiryForm.sender_phone}
                  onChange={(e) => setInquiryForm({ ...inquiryForm, sender_phone: e.target.value })}
                />
                <textarea
                  rows={3}
                  placeholder="I'm interested in this property…"
                  value={inquiryForm.message}
                  onChange={(e) => setInquiryForm({ ...inquiryForm, message: e.target.value })}
                />
                <button type="submit" className="btn-primary" disabled={inquirySubmitting}>
                  {inquirySubmitting ? "Sending…" : "Contact agent"}
                </button>
              </form>
            )}
          </aside>

          <aside className="watch-card">
            <h3>Price-drop alerts</h3>
            {priceWatch ? (
              <>
                <p className="muted">
                  Texting <strong>{priceWatch.phone_number}</strong> if this price drops.
                </p>
                <button className="btn-secondary" onClick={handleWatchToggle} disabled={watchSubmitting}>
                  {watchSubmitting ? "Working…" : "Turn off alerts"}
                </button>
              </>
            ) : (
              <form onSubmit={handleWatchToggle}>
                <p className="muted">Get a text the moment this price drops.</p>
                <input
                  type="tel"
                  placeholder="+91 98765 43210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
                <button type="submit" className="btn-primary" disabled={watchSubmitting}>
                  {watchSubmitting ? "Working…" : "Notify me"}
                </button>
              </form>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
