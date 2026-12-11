import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../AuthContext.jsx";

import { useTheme } from "./Theme.jsx";

const PROPERTY_BG_IMAGE =
  "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1920&q=80";

export default function LoginPage() {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  const navigate = useNavigate();
  const location = useLocation();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const registrationMessage =
    location.state?.registrationSuccess
      ? location.state.message
      : "";

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSubmitting(true);

    try {
      const trimmed = identifier.trim();

      const payload = trimmed.includes("@")
        ? {
            email: trimmed,
            username: trimmed,
            password,
          }
        : {
            username: trimmed,
            password,
          };

      const result = await login(payload);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      // Clear registration success message after login.
      if (result.user?.role === "landlord") {
        navigate("/landlord/dashboard", { replace: true });
      } else {
        navigate("/", { replace: true });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={`nyumba-login-page min-vh-100 d-flex align-items-center py-5 ${
        isDark ? "nyumba-login--dark" : "nyumba-login--light"
      }`}
    >
      <style>{`
        .nyumba-login-page {
          --nyumba-burgundy: #7a1c31;
          --nyumba-burgundy-dark: #5c1324;
          --nyumba-burgundy-light: #992640;
          --nyumba-burgundy-rgb: 122, 28, 49;

          color: var(--nyumba-text-primary) !important;
          background-color: var(--page-bg);
          background-image:
            var(--bg-overlay),
            radial-gradient(circle at 12% 15%, rgba(122, 28, 49, 0.14), transparent 44%),
            url("${PROPERTY_BG_IMAGE}") !important;
          background-size: cover !important;
          background-position: center !important;
          background-repeat: no-repeat !important;
        }

        .nyumba-login--light {
          --page-bg: #fffdfd;
          --bg-overlay: linear-gradient(
            180deg,
            rgba(255, 253, 253, 0.84) 0%,
            rgba(250, 247, 248, 0.90) 100%
          );
          --card-bg: rgba(255, 255, 255, 0.96);
          --card-border: #e5d8dc;
          --nyumba-text-primary: #0f172a;
          --nyumba-text-secondary: #475569;
          --nyumba-accent: #7a1c31;
          --input-bg: #ffffff;
          --input-border: #cbd5e1;
          --input-placeholder: #475569;
          --toggle-bg: #f8fafc;
          --toggle-hover-bg: #f1f5f9;
          --divider-color: #e5d8dc;
          --theme-btn-bg: #ffffff;
        }

        .nyumba-login--dark {
          --page-bg: #111114;
          --bg-overlay: linear-gradient(
            180deg,
            rgba(17, 17, 20, 0.84) 0%,
            rgba(24, 24, 27, 0.90) 100%
          );
          --card-bg: rgba(24, 24, 27, 0.95);
          --card-border: #33333a;
          --nyumba-text-primary: #f8fafc;
          --nyumba-text-secondary: #cbd5e1;
          --nyumba-accent: #fda4af;
          --input-bg: #222226;
          --input-border: #475569;
          --input-placeholder: #94a3b8;
          --toggle-bg: #27272a;
          --toggle-hover-bg: #33333a;
          --divider-color: #33333a;
          --theme-btn-bg: #18181b;
        }

        .nyumba-auth-card {
          border-radius: 1.25rem;
          border: 1px solid var(--card-border) !important;
          box-shadow: 0 24px 52px -16px rgba(45, 10, 18, 0.28);
          background-color: var(--card-bg) !important;
          backdrop-filter: blur(6px);
          color: var(--nyumba-text-primary) !important;
          overflow: hidden;
        }

        .nyumba-brand-badge {
          width: 44px;
          height: 44px;
          border-radius: 12px;
          background: linear-gradient(135deg, var(--nyumba-burgundy-light), var(--nyumba-burgundy-dark));
          color: #ffffff !important;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 8px 18px -6px rgba(122, 28, 49, 0.55);
          flex-shrink: 0;
        }

        .nyumba-brand-label {
          color: var(--nyumba-accent) !important;
          font-size: 0.75rem;
          letter-spacing: 0.09em;
        }

        .nyumba-heading {
          color: var(--nyumba-text-primary) !important;
        }

        .nyumba-subtext {
          color: var(--nyumba-text-secondary) !important;
        }

        .nyumba-label {
          color: var(--nyumba-text-primary) !important;
        }

        .nyumba-theme-btn {
          background-color: var(--theme-btn-bg) !important;
          border: 1.5px solid var(--input-border) !important;
          color: var(--nyumba-text-primary) !important;
          font-weight: 600;
          border-radius: 0.65rem;
        }

        .nyumba-theme-btn:hover {
          border-color: var(--nyumba-accent) !important;
          color: var(--nyumba-accent) !important;
        }

        .nyumba-input {
          border-radius: 0.75rem !important;
          padding: 0.7rem 0.9rem;
          border: 1.5px solid var(--input-border) !important;
          background-color: var(--input-bg) !important;
          color: var(--nyumba-text-primary) !important;
          font-weight: 500;
        }

        .nyumba-input::placeholder {
          color: var(--input-placeholder) !important;
          opacity: 1 !important;
          font-weight: 400;
        }

        .nyumba-input:focus {
          background-color: var(--input-bg) !important;
          color: var(--nyumba-text-primary) !important;
          border-color: var(--nyumba-burgundy) !important;
          box-shadow: 0 0 0 0.22rem rgba(122, 28, 49, 0.18) !important;
        }

        /* Keep browser autofill readable in both light and dark modes */
        .nyumba-login--light .nyumba-input:-webkit-autofill,
        .nyumba-login--light .nyumba-input:-webkit-autofill:hover,
        .nyumba-login--light .nyumba-input:-webkit-autofill:focus {
          -webkit-text-fill-color: #0f172a !important;
          -webkit-box-shadow: 0 0 0px 1000px #ffffff inset !important;
          transition: background-color 5000s ease-in-out 0s;
        }

        .nyumba-login--dark .nyumba-input:-webkit-autofill,
        .nyumba-login--dark .nyumba-input:-webkit-autofill:hover,
        .nyumba-login--dark .nyumba-input:-webkit-autofill:focus {
          -webkit-text-fill-color: #f8fafc !important;
          -webkit-box-shadow: 0 0 0px 1000px #222226 inset !important;
          transition: background-color 5000s ease-in-out 0s;
        }

        .nyumba-toggle-btn {
          border-radius: 0 0.75rem 0.75rem 0 !important;
          border: 1.5px solid var(--input-border) !important;
          border-left: none !important;
          background-color: var(--toggle-bg) !important;
          color: var(--nyumba-text-primary) !important;
          font-size: 0.8125rem;
          font-weight: 600;
        }

        .nyumba-toggle-btn:hover,
        .nyumba-toggle-btn:focus {
          background-color: var(--toggle-hover-bg) !important;
          color: var(--nyumba-accent) !important;
          border-color: var(--nyumba-burgundy) !important;
        }

        .nyumba-submit-btn {
          background: linear-gradient(135deg, var(--nyumba-burgundy-light), var(--nyumba-burgundy-dark)) !important;
          border: none !important;
          color: #ffffff !important;
          border-radius: 0.75rem;
          padding: 0.74rem 1rem;
          font-weight: 600;
          letter-spacing: 0.01em;
          box-shadow: 0 10px 22px -8px rgba(122, 28, 49, 0.6);
        }

        .nyumba-submit-btn:hover:not(:disabled) {
          color: #ffffff !important;
          filter: brightness(1.06);
          transform: translateY(-1px);
        }

        .nyumba-submit-btn:disabled {
          opacity: 0.75;
          color: #ffffff !important;
        }

        .nyumba-divider {
          border-color: var(--divider-color) !important;
          opacity: 1;
        }

        .nyumba-link {
          color: var(--nyumba-accent) !important;
          text-decoration: underline;
          text-decoration-color: var(--nyumba-accent);
          text-underline-offset: 3px;
          text-decoration-thickness: 2px;
        }

        .nyumba-link:hover {
          opacity: 0.85;
        }

        .nyumba-alert-success {
          background-color: #ecfdf5 !important;
          border: 1px solid #6ee7b7 !important;
          color: #064e3b !important;
        }

        .nyumba-alert-error {
          background-color: #fef2f2 !important;
          border: 1px solid #fca5a5 !important;
          color: #7f1d1d !important;
        }
      `}</style>

      <div className="container">
        <div className="row justify-content-center">
          <div className="col-sm-10 col-md-7 col-lg-5 col-xl-4">
            <div className="card nyumba-auth-card">
              <div className="card-body p-4 p-sm-5">

                <div className="d-flex align-items-center justify-content-between gap-2 mb-3">
                  <div className="d-flex align-items-center gap-3">
                    <span className="nyumba-brand-badge" aria-hidden="true">
                      <svg
                        width="22"
                        height="22"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M3 10.5L12 3l9 7.5" />
                        <path d="M5 9.5V20h14V9.5" />
                        <path d="M10 20v-6h4v6" />
                      </svg>
                    </span>

                    <div>
                      <span className="text-uppercase fw-bold d-block nyumba-brand-label">
                        NyumbaLink
                      </span>
                      <h1 className="h4 mb-0 fw-bold nyumba-heading">
                        Welcome back
                      </h1>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="btn nyumba-theme-btn btn-sm px-2.5 py-1"
                  >
                    {isDark ? "Light Mode" : "Dark Mode"}
                  </button>
                </div>

                <p className="nyumba-subtext small mb-4">
                  Sign in with your username or email address to access your account.
                </p>

                {registrationMessage && (
                  <div
                    className="alert nyumba-alert-success rounded-3 small"
                    role="status"
                  >
                    <strong>Registration successful!</strong>
                    <br />
                    {registrationMessage}
                  </div>
                )}

                {error && (
                  <div
                    className="alert nyumba-alert-error d-flex align-items-center gap-2 py-2 px-3 small rounded-3 mb-3"
                    role="alert"
                  >
                    <span className="fw-bold" aria-hidden="true">!</span>
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit}>

                  <div className="mb-3">
                    <label
                      htmlFor="loginIdentifier"
                      className="form-label small fw-semibold nyumba-label"
                    >
                      Username or Email
                    </label>

                    <input
                      id="loginIdentifier"
                      type="text"
                      className="form-control nyumba-input"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="e.g. hunter1 or name@example.com"
                      autoComplete="username"
                      required
                    />
                  </div>

                  <div className="mb-4">
                    <label
                      htmlFor="loginPassword"
                      className="form-label small fw-semibold nyumba-label"
                    >
                      Password
                    </label>

                    <div className="input-group">
                      <input
                        id="loginPassword"
                        type={showPassword ? "text" : "password"}
                        className="form-control nyumba-input"
                        style={{
                          borderTopRightRadius: 0,
                          borderBottomRightRadius: 0,
                        }}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        autoComplete="current-password"
                        required
                      />

                      <button
                        type="button"
                        className="btn nyumba-toggle-btn"
                        onClick={() =>
                          setShowPassword((prev) => !prev)
                        }
                        aria-label={
                          showPassword ? "Hide password" : "Show password"
                        }
                      >
                        {showPassword ? "Hide" : "Show"}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="btn w-100 nyumba-submit-btn"
                    disabled={submitting}
                  >
                    {submitting ? (
                      <span className="d-inline-flex align-items-center justify-content-center gap-2">
                        <span
                          className="spinner-border spinner-border-sm"
                          role="status"
                          aria-hidden="true"
                        />
                        <span>Signing in...</span>
                      </span>
                    ) : (
                      "Sign In"
                    )}
                  </button>

                </form>

                <hr className="my-4 nyumba-divider" />

                <p className="text-center small nyumba-subtext mb-0">
                  Don&apos;t have an account?{" "}
                  <Link
                    to="/register"
                    className="fw-semibold nyumba-link"
                  >
                    Create an account
                  </Link>
                </p>

              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}