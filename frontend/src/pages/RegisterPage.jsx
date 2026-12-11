import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext.jsx";

import { useTheme } from "./Theme.jsx";

const PROPERTY_BG_IMAGE =
  "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1920&q=80";

export default function RegisterPage() {
  const { register } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const navigate = useNavigate();

  const [form, setForm] = useState({
    username: "",
    email: "",
    first_name: "",
    last_name: "",
    phone_number: "",
    role: "house_hunter",
    password: "",
    password_confirm: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleRoleSelect = (roleValue) => {
    setForm((prev) => ({ ...prev, role: roleValue }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (form.password !== form.password_confirm) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    const payload = {
      username: form.username.trim(),
      email: form.email.trim(),
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      phone_number: form.phone_number.trim(),
      role: form.role,
      password: form.password,
      password_confirm: form.password_confirm,
    };

    const result = await register(payload);
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    if (form.role === "landlord") {
      navigate("/landlord/dashboard");
    } else {
      navigate("/");
    }
  };

  const eyeIcon = (visible) =>
    visible ? (
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
        <line x1="1" y1="1" x2="23" y2="23" />
      </svg>
    ) : (
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    );

  return (
    <div
      className={`nyumba-register-shell min-vh-100 d-flex align-items-center py-5 ${
        isDark ? "nyumba-reg--dark" : "nyumba-reg--light"
      }`}
    >
      <style>{`
        .nyumba-register-shell {
          --nyumba-burgundy: #7a1c31;
          --nyumba-burgundy-dark: #5c1324;
          --nyumba-burgundy-light: #992640;
          --nyumba-burgundy-rgb: 122, 28, 49;

          background-color: var(--page-bg);
          background-image:
            var(--bg-overlay),
            radial-gradient(circle at 12% 15%, rgba(var(--nyumba-burgundy-rgb), 0.16), transparent 44%),
            url("${PROPERTY_BG_IMAGE}") !important;
          background-size: cover !important;
          background-position: center !important;
          background-repeat: no-repeat !important;
          color: var(--nyumba-text);
        }

        .nyumba-reg--light {
          --page-bg: #f1e9ec;
          --bg-overlay: linear-gradient(
            180deg,
            rgba(244, 236, 239, 0.78) 0%,
            rgba(233, 222, 226, 0.86) 100%
          );
          --card-bg: rgba(250, 246, 247, 0.95);
          --card-border: #d9c8ce;
          --nyumba-text: #0f172a;
          --nyumba-text-soft: #334155;
          --nyumba-accent: #7a1c31;
          --role-bg: #f3ecee;
          --role-border: #cbb9bf;
          --role-active-bg: rgba(122, 28, 49, 0.13);
          --input-bg: #f7f3f4;
          --input-focus-bg: #fcfafb;
          --input-border: #b8c2cc;
          --input-placeholder: #475569;
          --divider-color: #d9c8ce;
          --theme-btn-bg: #f5eff1;
        }

        .nyumba-reg--dark {
          --page-bg: #111114;
          --bg-overlay: linear-gradient(
            180deg,
            rgba(17, 17, 20, 0.84) 0%,
            rgba(24, 24, 27, 0.90) 100%
          );
          --card-bg: rgba(24, 24, 27, 0.95);
          --card-border: #33333a;
          --nyumba-text: #f8fafc;
          --nyumba-text-soft: #cbd5e1;
          --nyumba-accent: #fda4af;
          --role-bg: #222226;
          --role-border: #3f3f46;
          --role-active-bg: rgba(253, 164, 175, 0.14);
          --input-bg: #222226;
          --input-focus-bg: #27272a;
          --input-border: #475569;
          --input-placeholder: #94a3b8;
          --divider-color: #33333a;
          --theme-btn-bg: #18181b;
        }

        .nyumba-register-shell h1,
        .nyumba-register-shell h2,
        .nyumba-register-shell h3,
        .nyumba-register-shell h4,
        .nyumba-register-shell h5,
        .nyumba-register-shell p,
        .nyumba-register-shell label,
        .nyumba-register-shell span,
        .nyumba-register-shell select,
        .nyumba-register-shell option {
          color: var(--nyumba-text);
        }

        .nyumba-subcopy {
          color: var(--nyumba-text-soft) !important;
        }

        .nyumba-reg-card {
          background-color: var(--card-bg) !important;
          backdrop-filter: blur(6px);
          border-radius: 1.35rem;
          border: 1px solid var(--card-border) !important;
          box-shadow: 0 24px 52px -18px rgba(45, 10, 18, 0.3);
          position: relative;
          overflow: hidden;
          color: var(--nyumba-text) !important;
        }

        .nyumba-reg-card::before {
          content: "";
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 4px;
          background: linear-gradient(90deg, var(--nyumba-burgundy), var(--nyumba-burgundy-light));
        }

        .nyumba-brand-badge {
          width: 44px;
          height: 44px;
          border-radius: 13px;
          background: linear-gradient(135deg, var(--nyumba-burgundy-light), var(--nyumba-burgundy-dark));
          color: #ffffff !important;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 10px 20px -8px rgba(var(--nyumba-burgundy-rgb), 0.65);
          flex-shrink: 0;
        }

        .nyumba-theme-btn {
          background-color: var(--theme-btn-bg) !important;
          border: 1.5px solid var(--input-border) !important;
          color: var(--nyumba-text) !important;
          font-weight: 600;
          border-radius: 0.65rem;
        }

        .nyumba-theme-btn:hover {
          border-color: var(--nyumba-accent) !important;
          color: var(--nyumba-accent) !important;
        }

        .nyumba-role-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 0.75rem;
        }

        .nyumba-role-card {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          text-align: left;
          padding: 0.75rem 0.9rem;
          border-radius: 0.85rem;
          border: 1.5px solid var(--role-border);
          background-color: var(--role-bg);
          color: var(--nyumba-text) !important;
          transition: all 0.16s ease;
          cursor: pointer;
        }

        .nyumba-role-card:hover {
          border-color: var(--nyumba-accent);
          background-color: var(--role-active-bg);
        }

        .nyumba-role-card.is-active {
          border-color: var(--nyumba-accent);
          background-color: var(--role-active-bg);
          box-shadow: 0 6px 16px -8px rgba(var(--nyumba-burgundy-rgb), 0.45);
        }

        .nyumba-input,
        .nyumba-select {
          border-radius: 0.72rem;
          border: 1.5px solid var(--input-border) !important;
          background-color: var(--input-bg) !important;
          color: var(--nyumba-text) !important;
          font-size: 0.92rem;
          padding: 0.58rem 0.82rem;
          transition: all 0.16s ease;
        }

        .nyumba-input::placeholder {
          color: var(--input-placeholder) !important;
          opacity: 1 !important;
        }

        .nyumba-input:focus,
        .nyumba-select:focus {
          background-color: var(--input-focus-bg) !important;
          color: var(--nyumba-text) !important;
          border-color: var(--nyumba-burgundy) !important;
          box-shadow: 0 0 0 0.2rem rgba(var(--nyumba-burgundy-rgb), 0.18) !important;
        }

        .nyumba-reg--light .nyumba-input:-webkit-autofill,
        .nyumba-reg--light .nyumba-input:-webkit-autofill:hover,
        .nyumba-reg--light .nyumba-input:-webkit-autofill:focus {
          -webkit-text-fill-color: #0f172a !important;
          -webkit-box-shadow: 0 0 0px 1000px #f7f3f4 inset !important;
          transition: background-color 5000s ease-in-out 0s;
        }

        .nyumba-reg--dark .nyumba-input:-webkit-autofill,
        .nyumba-reg--dark .nyumba-input:-webkit-autofill:hover,
        .nyumba-reg--dark .nyumba-input:-webkit-autofill:focus {
          -webkit-text-fill-color: #f8fafc !important;
          -webkit-box-shadow: 0 0 0px 1000px #222226 inset !important;
          transition: background-color 5000s ease-in-out 0s;
        }

        .nyumba-pw-toggle {
          position: absolute;
          right: 0.65rem;
          top: 50%;
          transform: translateY(-50%);
          border: none;
          background: transparent;
          color: var(--nyumba-text) !important;
          padding: 0.25rem;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }

        .nyumba-submit-btn {
          background: linear-gradient(135deg, var(--nyumba-burgundy-light) 0%, var(--nyumba-burgundy-dark) 100%) !important;
          border: none !important;
          color: #ffffff !important;
          border-radius: 0.8rem;
          padding: 0.72rem 1.25rem;
          font-weight: 600;
          box-shadow: 0 12px 24px -8px rgba(var(--nyumba-burgundy-rgb), 0.65);
          transition: transform 0.16s ease, filter 0.16s ease, box-shadow 0.16s ease;
        }

        .nyumba-submit-btn span {
          color: #ffffff !important;
        }

        .nyumba-submit-btn:hover:not(:disabled) {
          filter: brightness(1.07);
          transform: translateY(-1px);
          box-shadow: 0 16px 28px -8px rgba(var(--nyumba-burgundy-rgb), 0.72);
        }

        .nyumba-submit-btn:disabled {
          opacity: 0.72;
        }

        .nyumba-divider {
          border-color: var(--divider-color) !important;
          opacity: 1;
        }

        .nyumba-signin-link {
          color: var(--nyumba-accent) !important;
          font-weight: 700;
          text-decoration: underline;
          text-decoration-color: var(--nyumba-accent);
          text-underline-offset: 3px;
        }
      `}</style>

      <div className="container">
        <div className="row justify-content-center">
          <div className="col-md-9 col-lg-7 col-xl-6">
            <div className="card nyumba-reg-card">
              <div className="card-body p-4 p-sm-5">
                <div className="d-flex align-items-start justify-content-between gap-3 mb-3">
                  <div className="d-flex align-items-center gap-3">
                    <span className="nyumba-brand-badge" aria-hidden="true">
                      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M3 10.5L12 3l9 7.5" />
                        <path d="M5 9.5V20h14V9.5" />
                        <path d="M10 20v-6h4v6" />
                      </svg>
                    </span>
                    <div>
                      <h1 className="h4 mb-0 fw-bold">Create a NyumbaLink Account</h1>
                      <p className="nyumba-subcopy small mb-0">
                        Choose whether you are hunting for a rental or listing properties as a landlord.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="btn nyumba-theme-btn btn-sm px-2.5 py-1 flex-shrink-0"
                  >
                    {isDark ? "Light Mode" : "Dark Mode"}
                  </button>
                </div>

                {error && (
                  <div className="alert alert-danger rounded-3 fw-medium small mt-3" role="alert">
                    {error}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="mt-3">
                  <div className="mb-3">
                    <div className="nyumba-role-grid mb-2">
                      <button
                        type="button"
                        className={`nyumba-role-card ${form.role === "house_hunter" ? "is-active" : ""}`}
                        onClick={() => handleRoleSelect("house_hunter")}
                      >
                        <span className="fw-bold small">House Hunter</span>
                        <span className="small nyumba-subcopy">Browse units, book viewings &amp; apply</span>
                      </button>

                      <button
                        type="button"
                        className={`nyumba-role-card ${form.role === "landlord" ? "is-active" : ""}`}
                        onClick={() => handleRoleSelect("landlord")}
                      >
                        <span className="fw-bold small">Landlord</span>
                        <span className="small nyumba-subcopy">List rentals &amp; manage applications</span>
                      </button>
                    </div>

                    <label htmlFor="role" className="form-label small fw-bold mb-1">
                      Account Role
                    </label>
                    <select
                      id="role"
                      name="role"
                      className="form-select nyumba-select"
                      value={form.role}
                      onChange={handleChange}
                    >
                      <option value="house_hunter">House Hunter</option>
                      <option value="landlord">Landlord</option>
                    </select>
                  </div>

                  <div className="row g-3 mb-3">
                    <div className="col-md-6">
                      <label htmlFor="first_name" className="form-label small fw-bold">
                        First Name
                      </label>
                      <input
                        id="first_name"
                        name="first_name"
                        type="text"
                        className="form-control nyumba-input"
                        placeholder="e.g. Wanjiku"
                        value={form.first_name}
                        onChange={handleChange}
                        required
                      />
                    </div>
                    <div className="col-md-6">
                      <label htmlFor="last_name" className="form-label small fw-bold">
                        Last Name
                      </label>
                      <input
                        id="last_name"
                        name="last_name"
                        type="text"
                        className="form-control nyumba-input"
                        placeholder="e.g. Kamau"
                        value={form.last_name}
                        onChange={handleChange}
                        required
                      />
                    </div>
                  </div>

                  <div className="row g-3 mb-3">
                    <div className="col-md-6">
                      <label htmlFor="username" className="form-label small fw-bold">
                        Username
                      </label>
                      <input
                        id="username"
                        name="username"
                        type="text"
                        className="form-control nyumba-input"
                        placeholder="e.g. wanjiku_k"
                        value={form.username}
                        onChange={handleChange}
                        required
                      />
                    </div>
                    <div className="col-md-6">
                      <label htmlFor="phone_number" className="form-label small fw-bold">
                        Phone Number
                      </label>
                      <input
                        id="phone_number"
                        name="phone_number"
                        type="text"
                        className="form-control nyumba-input"
                        value={form.phone_number}
                        onChange={handleChange}
                        placeholder="e.g. 0712345678"
                      />
                    </div>
                  </div>

                  <div className="mb-3">
                    <label htmlFor="email" className="form-label small fw-bold">
                      Email Address
                    </label>
                    <input
                      id="email"
                      name="email"
                      type="email"
                      className="form-control nyumba-input"
                      placeholder="name@example.com"
                      value={form.email}
                      onChange={handleChange}
                      required
                    />
                  </div>

                  <div className="row g-3 mb-4">
                    <div className="col-md-6">
                      <label htmlFor="password" className="form-label small fw-bold">
                        Password
                      </label>
                      <div className="position-relative">
                        <input
                          id="password"
                          name="password"
                          type={showPassword ? "text" : "password"}
                          className="form-control nyumba-input pe-5"
                          placeholder="Min. 8 characters"
                          value={form.password}
                          onChange={handleChange}
                          minLength={8}
                          required
                        />
                        <button
                          type="button"
                          className="nyumba-pw-toggle"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                        >
                          {eyeIcon(showPassword)}
                        </button>
                      </div>
                    </div>
                    <div className="col-md-6">
                      <label htmlFor="password_confirm" className="form-label small fw-bold">
                        Confirm Password
                      </label>
                      <div className="position-relative">
                        <input
                          id="password_confirm"
                          name="password_confirm"
                          type={showConfirmPassword ? "text" : "password"}
                          className="form-control nyumba-input pe-5"
                          placeholder="Repeat password"
                          value={form.password_confirm}
                          onChange={handleChange}
                          minLength={8}
                          required
                        />
                        <button
                          type="button"
                          className="nyumba-pw-toggle"
                          onClick={() => setShowConfirmPassword((prev) => !prev)}
                          aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                        >
                          {eyeIcon(showConfirmPassword)}
                        </button>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="btn nyumba-submit-btn w-100"
                    disabled={submitting}
                  >
                    <span>{submitting ? "Creating Account..." : "Register"}</span>
                  </button>
                </form>

                <hr className="my-4 nyumba-divider" />
                <p className="text-center small mb-0">
                  Already have an account?{" "}
                  <Link to="/login" className="nyumba-signin-link">
                    Sign in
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