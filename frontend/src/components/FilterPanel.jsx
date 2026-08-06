const PROPERTY_TYPES = ["apartment", "villa", "house", "commercial", "plot"];

export default function FilterPanel({ filters, onChange }) {
  const set = (key, value) => onChange({ ...filters, [key]: value });

  return (
    <aside className="filter-panel">
      <h3>Filters</h3>

      <div className="filter-group">
        <label>Listing type</label>
        <div className="pill-row">
          {["", "sale", "rent"].map((t) => (
            <button
              key={t || "any"}
              className={`pill ${filters.listing_type === t ? "active" : ""}`}
              onClick={() => set("listing_type", t)}
            >
              {t === "" ? "Any" : t === "sale" ? "For Sale" : "For Rent"}
            </button>
          ))}
        </div>
      </div>

      <div className="filter-group">
        <label>Property type</label>
        <select
          value={filters.property_type || ""}
          onChange={(e) => set("property_type", e.target.value)}
        >
          <option value="">Any</option>
          {PROPERTY_TYPES.map((t) => (
            <option key={t} value={t}>
              {t[0].toUpperCase() + t.slice(1)}
            </option>
          ))}
        </select>
      </div>

      <div className="filter-group">
        <label>City</label>
        <input
          type="text"
          placeholder="e.g. Durgapur"
          value={filters.city || ""}
          onChange={(e) => set("city", e.target.value)}
        />
      </div>

      <div className="filter-group">
        <label>Price range</label>
        <div className="range-row">
          <input
            type="number"
            placeholder="Min"
            value={filters.min_price || ""}
            onChange={(e) => set("min_price", e.target.value)}
          />
          <span>–</span>
          <input
            type="number"
            placeholder="Max"
            value={filters.max_price || ""}
            onChange={(e) => set("max_price", e.target.value)}
          />
        </div>
      </div>

      <div className="filter-group">
        <label>Min bedrooms</label>
        <select
          value={filters.bedrooms || ""}
          onChange={(e) => set("bedrooms", e.target.value)}
        >
          <option value="">Any</option>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n}+
            </option>
          ))}
        </select>
      </div>

      <div className="filter-group">
        <label>Sort by</label>
        <select
          value={filters.ordering || ""}
          onChange={(e) => set("ordering", e.target.value)}
        >
          <option value="">Newest</option>
          <option value="price">Price: Low to High</option>
          <option value="-price">Price: High to Low</option>
          <option value="size_sqft">Size: Small to Large</option>
          <option value="-size_sqft">Size: Large to Small</option>
        </select>
      </div>
    </aside>
  );
}
