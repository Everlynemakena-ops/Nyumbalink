import { Component, useEffect } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";

import { ThemeProvider, useTheme } from "./pages/Theme.jsx";

import Navbar from "./components/Navbar.jsx";
import NyumbaLinkChatbox from "./components/NyumbaLinkChatbox.jsx";

import Homepage from "./pages/Homepage.jsx";
import PropertyDetailPage from "./pages/PropertyDetailPage.jsx";
import SmartMatchesPage from "./pages/SmartMatchesPage.jsx";
import SavedPropertiesPage from "./pages/SavedPropertiesPage.jsx";
import HunterActivityPage from "./pages/HunterActivityPage.jsx";
import HouseHunterViewings from "./pages/HouseHunterViewings.jsx";

import AddPropertyPage from "./pages/AddPropertyPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";
import MoveInPaymentPage from "./pages/MoveInPaymentPage.jsx";
import LandlordDashboard from "./pages/LandlordDashboard.jsx";
import AboutPage from "./pages/AboutPage.jsx";

import "leaflet/dist/leaflet.css";

class RouteErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || "Something went wrong rendering this page.",
    };
  }

  componentDidCatch(error, info) {
    console.error("Route render error:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="container py-5">
          <div className="alert alert-danger border-0 shadow-sm">
            <h5 className="alert-heading mb-1">Unable to display this view</h5>
            <p className="mb-3 small">{this.state.errorMessage}</p>
            <button
              type="button"
              className="btn btn-sm btn-dark"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: "" });
                window.location.reload();
              }}
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function HashScrollHandler() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    let timer;

    if (!hash) {
      window.scrollTo({
        top: 0,
        behavior: "smooth",
      });

      return;
    }

    const id = decodeURIComponent(hash.slice(1));

    timer = window.setTimeout(() => {
      const element = document.getElementById(id);

      if (!element) return;

      const offset = 76;

      const position =
        element.getBoundingClientRect().top +
        window.scrollY -
        offset;

      window.scrollTo({
        top: position,
        behavior: "smooth",
      });
    }, 100);

    return () => window.clearTimeout(timer);
  }, [pathname, hash]);

  return null;
}

function AppShell() {
  const { pathname } = useLocation();
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const isAuthRoute =
    pathname === "/login" ||
    pathname === "/register";

  const portal = pathname.startsWith("/landlord")
    ? "landlord"
    : "house_hunter";

  useEffect(() => {
    document.body.style.backgroundColor = isDark ? "#111114" : "#faf7f8";
    document.body.style.color = isDark ? "#f8fafc" : "#111827";
  }, [isDark]);

  return (
    <div
      className={`nyumba-app-shell min-vh-100 d-flex flex-column ${
        isDark ? "nyumba-shell--dark" : "nyumba-shell--light"
      }`}
    >
      <style>{`
        .nyumba-app-shell {
          --nyumba-burgundy: #7a1c31;
          --nyumba-burgundy-dark: #5c1324;
          --nyumba-burgundy-light: #992640;
          --nyumba-burgundy-rgb: 122, 28, 49;
          color: var(--shell-text);
          background-color: var(--shell-bg);
          -webkit-font-smoothing: antialiased;
        }

        .nyumba-shell--light {
          --shell-bg: #faf7f8;
          --shell-footer-bg: #ffffff;
          --shell-border: rgba(122, 28, 49, 0.12);
          --shell-text: #111827;
        }

        .nyumba-shell--dark {
          --shell-bg: #111114;
          --shell-footer-bg: #18181b;
          --shell-border: #33333a;
          --shell-text: #f8fafc;
        }

        .nyumba-shell--light.nyumba-app-shell {
          background:
            radial-gradient(
              circle at 0% 0%,
              rgba(var(--nyumba-burgundy-rgb), 0.045),
              transparent 38%
            ),
            radial-gradient(
              circle at 100% 100%,
              rgba(var(--nyumba-burgundy-rgb), 0.04),
              transparent 40%
            ),
            #faf7f8;
        }

        .nyumba-shell--dark.nyumba-app-shell {
          background:
            radial-gradient(
              circle at 0% 0%,
              rgba(253, 164, 175, 0.06),
              transparent 38%
            ),
            radial-gradient(
              circle at 100% 100%,
              rgba(var(--nyumba-burgundy-rgb), 0.14),
              transparent 40%
            ),
            #111114;
        }

        .nyumba-main {
          padding-top: 76px;
        }

        .nyumba-main--auth {
          padding-top: 76px;
        }

        .nyumba-footer {
          background-color: var(--shell-footer-bg);
          border-top: 1px solid var(--shell-border);
          color: var(--shell-text);
        }

        .nyumba-footer-dot {
          display: inline-block;
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background-color: var(--nyumba-burgundy);
        }
      `}</style>

      <Navbar />

      <main
        className={`flex-grow-1 ${
          isAuthRoute
            ? "nyumba-main--auth"
            : "nyumba-main"
        }`}
      >
        <RouteErrorBoundary>
          <Routes>
            <Route path="/" element={<Homepage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/properties/:id" element={<PropertyDetailPage />} />
            <Route path="/matches" element={<SmartMatchesPage />} />
            <Route path="/shortlist" element={<SavedPropertiesPage />} />
            <Route path="/my-activity" element={<HunterActivityPage />} />
            <Route path="/viewings" element={<HouseHunterViewings />} />
            <Route path="/landlord/dashboard" element={<LandlordDashboard />} />
            <Route path="/landlord/add-property" element={<AddPropertyPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/move-in-payment" element={<MoveInPaymentPage />} />
            <Route
              path="/move-in-payment/:applicationId"
              element={<MoveInPaymentPage />}
            />
            <Route
              path="/landlord/move-in-payment/:applicationId"
              element={<MoveInPaymentPage />}
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </RouteErrorBoundary>
      </main>

      {!isAuthRoute && (
        <footer className="nyumba-footer py-3 mt-5">
          <div className="container d-flex flex-column flex-sm-row align-items-center justify-content-between gap-2 small">
            <div className="d-flex align-items-center gap-2 fw-semibold">
              <span className="nyumba-footer-dot" />
              <span>NyumbaLink</span>
            </div>
            <span>Verified rentals &amp; smart home matching.</span>
          </div>
        </footer>
      )}

      <NyumbaLinkChatbox portal={portal} />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <HashScrollHandler />
        <AppShell />
      </BrowserRouter>
    </ThemeProvider>
  );
}