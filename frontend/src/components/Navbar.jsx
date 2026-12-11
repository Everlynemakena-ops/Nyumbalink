import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext.jsx";

export default function Navbar() {
  const { user, isAuthenticated, isLandlord, isHouseHunter, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <nav className="navbar navbar-expand-lg navbar-dark bg-dark shadow-sm">
      <div className="container">
        <Link className="navbar-brand fw-bold" to="/">
          NyumbaLink
        </Link>

        <button
          className="navbar-toggler"
          type="button"
          data-bs-toggle="collapse"
          data-bs-target="#nyumbaNavbar"
          aria-controls="nyumbaNavbar"
          aria-expanded="false"
          aria-label="Toggle navigation"
        >
          <span className="navbar-toggler-icon" />
        </button>

        <div className="collapse navbar-collapse" id="nyumbaNavbar">
          <ul className="navbar-nav me-auto mb-2 mb-lg-0">
            <li className="nav-item">
              <NavLink className="nav-link" to="/" end>
                Explore
              </NavLink>
            </li>

            {isAuthenticated && isHouseHunter && (
              <>
                <li className="nav-item">
                  <NavLink className="nav-link" to="/matches">
                    Smart Matches
                  </NavLink>
                </li>
                <li className="nav-item">
                  <NavLink className="nav-link" to="/shortlist">
                    Shortlist & Compare
                  </NavLink>
                </li>
                <li className="nav-item">
                  <NavLink className="nav-link" to="/my-activity">
                    Viewings & Applications
                  </NavLink>
                </li>
              </>
            )}

            {isAuthenticated && isLandlord && (
              <>
                <li className="nav-item">
                  <NavLink className="nav-link" to="/landlord/dashboard">
                    Landlord Dashboard
                  </NavLink>
                </li>
                <li className="nav-item">
                  <NavLink className="nav-link" to="/landlord/add-property">
                    List Property
                  </NavLink>
                </li>
              </>
            )}
          </ul>

          <div className="d-flex align-items-center gap-2">
            {isAuthenticated ? (
              <>
                <span className="text-light small me-2">
                  <strong>{user?.username}</strong> ({user?.role})
                </span>
                <button
                  type="button"
                  className="btn btn-outline-light btn-sm"
                  onClick={handleLogout}
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link className="btn btn-outline-light btn-sm" to="/login">
                  Login
                </Link>
                <Link className="btn btn-primary btn-sm" to="/register">
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}