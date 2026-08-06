import { useEffect, useMemo, useState } from "react";
import FilterPanel from "../components/FilterPanel.jsx";
import MapView from "../components/MapView.jsx";
import PropertyGrid from "../components/PropertyGrid.jsx";
import SearchBar from "../components/SearchBar.jsx";
import Skyline from "../components/Skyline.jsx";
import { fetchMapMarkers, fetchProperties } from "../api.js";

export default function PropertyListPage() {
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({});
  const [properties, setProperties] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [markers, setMarkers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState("grid"); // grid | map

  const queryParams = useMemo(() => {
    const params = { ...filters };
    if (search) params.search = search;
    Object.keys(params).forEach((k) => {
      if (params[k] === "" || params[k] == null) delete params[k];
    });
    return params;
  }, [search, filters]);

  useEffect(() => {
    setLoading(true);
    fetchProperties(queryParams)
      .then((data) => {
        const results = data.results || data;
        setProperties(results);
        setTotalCount(typeof data.count === "number" ? data.count : results.length);
      })
      .catch(() => {
        setProperties([]);
        setTotalCount(0);
      })
      .finally(() => setLoading(false));
  }, [queryParams]);

  useEffect(() => {
    if (view === "map") {
      fetchMapMarkers(queryParams)
        .then(setMarkers)
        .catch(() => setMarkers([]));
    }
  }, [view, queryParams]);

  return (
    <div className="list-page">
      <section className="hero">
        <Skyline />
        <div className="hero-content">
          <h1>
            Find a place worth
            <br />
            drawing up plans for.
          </h1>
          <p>Search verified listings by price, size, and what's actually nearby — schools, hospitals, parks.</p>
          <SearchBar value={search} onChange={setSearch} />
        </div>
      </section>

      <div className="list-page__toolbar">
        <span className="result-count">
          {loading ? "Searching…" : `${totalCount} propert${totalCount === 1 ? "y" : "ies"} found`}
        </span>
        <div className="view-toggle">
          <button className={view === "grid" ? "active" : ""} onClick={() => setView("grid")}>
            List
          </button>
          <button className={view === "map" ? "active" : ""} onClick={() => setView("map")}>
            Map
          </button>
        </div>
      </div>

      <div className="list-page__body">
        <FilterPanel filters={filters} onChange={setFilters} />
        <div className="list-page__results">
          {view === "grid" ? (
            <PropertyGrid properties={properties} loading={loading} />
          ) : (
            <MapView markers={markers} height={560} />
          )}
        </div>
      </div>
    </div>
  );
}
