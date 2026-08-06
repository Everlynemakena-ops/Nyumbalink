import { useEffect, useState } from "react";
import PropertyGrid from "../components/PropertyGrid.jsx";
import { fetchProperties } from "../api.js";
import { getSavedIds } from "../savedStorage.js";

export default function SavedPropertiesPage() {
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const ids = getSavedIds();
    if (!ids.length) {
      setProperties([]);
      setLoading(false);
      return;
    }
    // Demo backend has no bulk "id in [...]" endpoint wired up on the list
    // route, so fetch the (small) full list and filter client-side.
    fetchProperties({ ordering: "-created_at" })
      .then((data) => {
        const all = data.results || data;
        setProperties(all.filter((p) => ids.includes(p.id)));
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="list-page">
      <h2 className="page-title">Saved properties</h2>
      <PropertyGrid properties={properties} loading={loading} />
    </div>
  );
}
