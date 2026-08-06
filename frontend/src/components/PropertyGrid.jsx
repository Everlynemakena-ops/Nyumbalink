import PropertyCard from "./PropertyCard.jsx";

export default function PropertyGrid({ properties, loading }) {
  if (loading) {
    return <div className="state-msg">Loading properties…</div>;
  }
  if (!properties.length) {
    return <div className="state-msg">No properties match your filters.</div>;
  }
  return (
    <div className="property-grid">
      {properties.map((p) => (
        <PropertyCard key={p.id} property={p} />
      ))}
    </div>
  );
}
