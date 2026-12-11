import { Link, useNavigate } from "react-router-dom";
import { isSaved, toggleSaved } from "../savedStorage.js";
import { useAuth } from "../AuthContext.jsx";
import { useToast } from "../ToastContext.jsx";
import { useState } from "react";

function formatPrice(price, listingType) {
  const n = Number(price);
  const formatted = n >= 100000 ? `KSh${(n / 100000).toFixed(1)}L` : `KSh${n.toLocaleString()}`;
  return listingType === "rent" ? `${formatted}/mo` : formatted;
}

export default function PropertyCard({ property }) {
  const [saved, setSaved] = useState(isSaved(property.id));
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleSave = (e) => {
    e.preventDefault();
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

  const handleMouseMove = (e) => {
    const card = e.currentTarget;
    const rect = card.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width; // 0..1
    const py = (e.clientY - rect.top) / rect.height;
    const rotateY = (px - 0.5) * 14;
    const rotateX = (0.5 - py) * 14;
    card.style.setProperty("--rx", `${rotateX}deg`);
    card.style.setProperty("--ry", `${rotateY}deg`);
    card.style.setProperty("--glare-x", `${px * 100}%`);
    card.style.setProperty("--glare-y", `${py * 100}%`);
  };

  const handleMouseLeave = (e) => {
    const card = e.currentTarget;
    card.style.setProperty("--rx", "0deg");
    card.style.setProperty("--ry", "0deg");
  };

  return (
    <Link
      to={`/properties/${property.id}`}
      className="property-card"
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <div className="property-card__glare" />
      <div className="property-card__image">
        {property.thumbnail ? (
          <img src={property.thumbnail} alt={property.title} loading="lazy" />
        ) : (
          <div className="property-card__placeholder">No photo</div>
        )}
        <span className={`badge badge--${property.listing_type}`}>
          {property.listing_type === "rent" ? "For Rent" : "For Sale"}
        </span>
        <button
          className={`save-btn ${saved ? "saved" : ""}`}
          onClick={handleSave}
          aria-label="Save property"
        >
          {saved ? "♥" : "♡"}
        </button>
      </div>
      <div className="property-card__body">
        <div className="property-card__price">
          {formatPrice(property.price, property.listing_type)}
        </div>
        <h4>{property.title}</h4>
        <p className="muted">{property.city}</p>
        <div className="property-card__meta">
          <span>{property.bedrooms} bd</span>
          <span>{property.bathrooms} ba</span>
          <span>{property.size_sqft} sqft</span>
        </div>
        {property.average_rating && (
          <div className="rating">★ {property.average_rating}</div>
        )}
      </div>
    </Link>
  );
}
