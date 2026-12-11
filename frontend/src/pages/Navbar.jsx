import { useState, useEffect } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext.jsx";
import { useTheme } from "../pages/Theme.jsx";

export default function Navbar() {
  const { user, logout } = useAuth() || {};
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleLogout = () => {
    if (logout) logout();
    setMenuOpen(false);
    navigate("/login");
  };

  const isLandlord = user?.role === "landlord";

  const navItems = isLandlord
    ? [
        { to: "/", label: "Explore" },
        { to: "/landlord/dashboard", label: "Dashboard" },
        { to: "/landlord/add-property", label: "+ List Property" },
        { to: "/about", label: "About" },
      ]
    : [
        { to: "/", label: "Explore" },
        { to: "/matches", label: "Smart Matches" },
        { to: "/shortlist", label: "Shortlist" },
        { to: "/my-activity", label: "My Activity" },
        { to: "/about", label: "About" },
      ];

  return (
    <header
      className={`nyumba-navbar fixed-top ${
        isDark ? "nyumba-navbar--dark" : "nyumba-navbar--light"
      } ${scrolled ? "nyumba-navbar--scrolled" : ""}`}
    >
      <style>{`
        .nyumba-navbar {
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          transition: box-shadow 0.2s ease, background-color 0.2s ease;
          z-index: 1030;
        }
        .nyumba-navbar--light {
          --nav-bg: rgba(255, 255, 255, 0.88);
          --nav-bg-scrolled: rgba(255, 255, 255, 0.96);
          --nav-border: rgba(122, 28, 49, 0.12);
          --nav-text: #111827;
          --nav-hover-bg: rgba(122, 28, 49, 0.07);
          --nav-active-bg: rgba(122, 28, 49, 0.11);
          --nav-active-line: #7a1c31;
          --nav-ghost-bg: #ffffff;
          --nav-ghost-border: rgba(122, 28, 49, 0.25);
          --nav-pill-bg: rgba(122, 28, 49, 0.08);
          --nav-pill-border: rgba(122, 28, 49, 0.18);
          background: var(--nav-bg);
          border-bottom: 1px solid var(--nav-border);
          color: var(--nav-text);
        }
        .nyumba-navbar--dark {
          --nav-bg: rgba(24, 24, 27, 0.9);
          --nav-bg-scrolled: rgba(24, 24, 27, 0.98);
          --nav-border: #33333a;
          --nav-text: #f8fafc;
          --nav-hover-bg: rgba(253, 164, 175, 0.12);
          --nav-active-bg: rgba(253, 164, 175, 0.18);
          --nav-active-line: #fda4af;
          --nav-ghost-bg: #222226;
          --nav-ghost-border: #475569;
          --nav-pill-bg: rgba(253, 164, 175, 0.12);
          --nav-pill-border: rgba(253, 164, 175, 0.28);
          background: var(--nav-bg);
          border-bottom: 1px solid var(--nav-border);
          color: var(--nav-text);
        }
        .nyumba-navbar--scrolled {
          background: var(--nav-bg-scrolled);
          box-shadow: 0 10px 30px -15px rgba(0, 0, 0, 0.35);
        }
        .nyumba-nav-brand {
          color: var(--nav-text) !important;
          text-decoration: none;
          font-weight: 800;
          letter-spacing: -0.02em;
          font-size: 1.15rem;
        }
        .nyumba-nav-logo {
          width: 36px;
          height: 36px;
          border-radius: 10px;
          background: linear-gradient(135deg, #992640 0%, #5c1324 100%);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 6px 14px -4px rgba(122, 28, 49, 0.5);
        }
        .nyumba-nav-link {
          position: relative;
          color: var(--nav-text) !important;
          font-weight: 500;
          font-size: 0.92rem;
          padding: 0.45rem 0.85rem !important;
          border-radius: 0.65rem;
          transition: background-color 0.16s ease, color 0.16s ease;
        }
        .nyumba-nav-link:hover {
          background-color: var(--nav-hover-bg);
          color: var(--nav-text) !important;
        }
        .nyumba-nav-link.active {
          font-weight: 700;
          background-color: var(--nav-active-bg);
          color: var(--nav-text) !important;
        }
        .nyumba-nav-link.active::after {
          content: "";
          position: absolute;
          left: 0.85rem;
          right: 0.85rem;
          bottom: 4px;
          height: 2.5px;
          border-radius: 2px;
          background-color: var(--nav-active-line);
        }
        .nyumba-nav-ghost-btn {
          color: var(--nav-text);
          border: 1px solid var(--nav-ghost-border);
          background-color: var(--nav-ghost-bg);
          border-radius: 0.65rem;
          font-weight: 600;
          font-size: 0.875rem;
          padding: 0.42rem 0.95rem;
          transition: all 0.16s ease;
        }
        .nyumba-nav-ghost-btn:hover {
          color: var(--nav-text);
          border-color: var(--nav-active-line);
          background-color: var(--nav-hover-bg);
        }
        .nyumba-nav-cta-btn {
          background: linear-gradient(135deg, #7a1c31 0%, #5c1324 100%);
          border: none;
          color: #ffffff;
          border-radius: 0.65rem;
          font-weight: 600;
          font-size: 0.875rem;
          padding: 0.46rem 1rem;
          box-shadow: 0 6px 16px -6px rgba(122, 28, 49, 0.65);
          transition: transform 0.15s ease, filter 0.15s ease;
        }
        .nyumba-nav-cta-btn:hover {
          color: #ffffff;
          filter: brightness(1.07);
          transform: translateY(-1px);
        }
        .nyumba-user-pill {
          display: inline-flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0.3rem 0.75rem 0.3rem 0.35rem;
          border-radius: 999px;
          background-color: var(--nav-pill-bg);
          border: 1px solid var(--nav-pill-border);
          color: var(--nav-text);
          font-size: 0.85rem;
          font-weight: 600;
        }
        .nyumba-user-avatar {
          width: 26px;
          height: 26px;
          border-radius: 50%;
          background-color: #7a1c31;
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 0.75rem;
          font-weight: 700;
          text-transform: uppercase;
        }
        .nyumba-toggler {
          border: 1px solid var(--nav-ghost-border);
          border-radius: 0.6rem;
          padding: 0.35rem 0.6rem;
          background: var(--nav-ghost-bg);
          color: var(--nav-text);
        }
        .nyumba-toggler:focus {
          box-shadow: 0 0 0 0.2rem rgba(122, 28, 49, 0.16);
        }
      `}</style>

      <nav className="navbar navbar-expand-lg py-2">
        <div className="container">
          <Link to="/" className="nyumba-nav-brand d-flex align-items-center gap-2">
            <span className="nyumba-nav-logo" aria-hidden="true">
              <svg
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 10.5L12 3l9 7.5" />
                <path d="M5 9.5V20h14V9.5" />
                <path d="M10 20v-6h4v6" />
              </svg>
            </span>
            <span>NyumbaLink</span>
          </Link>

          <button
            type="button"
            className="navbar-toggler nyumba-toggler"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-label="Toggle navigation"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            >
              {menuOpen ? (
                <>
                  <path d="M18 6L6 18" />
                  <path d="M6 6l12 12" />
                </>
              ) : (
                <>
                  <path d="M4 7h16" />
                  <path d="M4 12h16" />
                  <path d="M4 17h16" />
                </>
              )}
            </svg>
          </button>

          <div className={`collapse navbar-collapse ${menuOpen ? "show mt-3 mt-lg-0" : ""}`}>
            <ul className="navbar-nav mx-auto gap-1">
              {navItems.map((item) => (
                <li className="nav-item" key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === "/"}
                    className={({ isActive }) =>
                      `nav-link nyumba-nav-link ${isActive ? "active" : ""}`
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>

            <div className="d-flex flex-column flex-lg-row align-items-stretch align-items-lg-center gap-2 mt-3 mt-lg-0">
              <button
                type="button"
                onClick={toggleTheme}
                className="btn nyumba-nav-ghost-btn text-center"
                aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              >
                {isDark ? "Light Mode" : "Dark Mode"}
              </button>

              {user ? (
                <>
                  <span className="nyumba-user-pill justify-content-center">
                    <span className="nyumba-user-avatar">
                      {(user.username || user.email || "U").charAt(0)}
                    </span>
                    <span>{user.username || user.email}</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="btn nyumba-nav-ghost-btn"
                  >
                    Sign Out
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" className="btn nyumba-nav-ghost-btn text-center">
                    Sign In
                  </Link>
                  <Link to="/register" className="btn nyumba-nav-cta-btn text-center">
                    Get Started
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </nav>
    </header>
  );
}