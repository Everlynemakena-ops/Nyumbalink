import { Link } from "react-router-dom";
import { useTheme } from "./Theme.jsx";

export default function AboutPage() {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  return (
    <div
      className="py-5"
      style={{
        minHeight: "calc(100vh - 56px)",
        backgroundColor: isDark ? "#081418" : "#f8fafc",
      }}
    >
      <div className="container py-3" style={{ maxWidth: "900px" }}>
        <span
          className="badge rounded-pill mb-2 px-3 py-2"
          style={{
            backgroundColor: isDark
              ? "rgba(13, 148, 136, 0.2)"
              : "rgba(13, 148, 136, 0.12)",
            color: isDark ? "#5eead4" : "#0f766e",
          }}
        >
          About NyumbaLink
        </span>
        <h1 className="fw-bold mb-3">Clear, Fair Rental Workflows in Kenya</h1>
        <p className="lead text-body-secondary mb-4">
          NyumbaLink helps house hunters discover honest listings on the map,
          book free viewings, apply digitally, and complete structured move-in
          checklists alongside verified landlords.
        </p>

        <div className="d-flex gap-3 flex-wrap">
          <Link
            to="/explore"
            className="btn text-white fw-semibold px-4"
            style={{ backgroundColor: "#0d9488", borderColor: "#0d9488" }}
          >
            Explore Listings
          </Link>
          <Link to="/" className="btn btn-outline-secondary px-4">
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}