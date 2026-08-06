import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext.jsx";
import Skyline from "../components/Skyline.jsx";

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    username: "",
    email: "",
    password: "",
    role: "buyer",
    agencyName: "",
    phone: "",
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [pendingMessage, setPendingMessage] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const data = await register(form.username.trim(), form.email.trim(), form.password, {
        role: form.role,
        agency_name: form.agencyName.trim(),
        phone: form.phone.trim(),
      });
      if (data.pending) {
        setPendingMessage(data.message);
      } else {
        navigate("/");
      }
    } catch (err) {
      const data = err?.response?.data;
      const msg = data ? Object.values(data).flat().join(" ") : "Could not register.";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-split">
      <div className="auth-visual">
        <Skyline />
        <div className="auth-visual__content">
          <h2>Start building your shortlist.</h2>
          <p>Save properties, leave reviews, and keep track of everything you've viewed.</p>
        </div>
      </div>

      <div className="auth-panel">
        {pendingMessage ? (
          <div className="auth-form">
            <h2>Application received</h2>
            <p className="auth-form__sub" style={{ marginBottom: 20 }}>
              {pendingMessage}
            </p>
            <Link to="/login" className="btn-primary" style={{ display: "block", textAlign: "center" }}>
              Go to login
            </Link>
          </div>
        ) : (
          <form className="auth-form" onSubmit={handleSubmit}>
            <h2>Create an account</h2>
            <p className="auth-form__sub">Takes less than a minute.</p>
            {error && <div className="auth-error">{error}</div>}

            <label>I am a</label>
            <div className="role-toggle">
              <button
                type="button"
                className={form.role === "buyer" ? "active" : ""}
                onClick={() => setForm({ ...form, role: "buyer" })}
              >
                Buyer / Renter
              </button>
              <button
                type="button"
                className={form.role === "agent" ? "active" : ""}
                onClick={() => setForm({ ...form, role: "agent" })}
              >
                Real Estate Agent
              </button>
            </div>

            <label>Username</label>
            <input
              type="text"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              required
              autoFocus
            />
            <label>Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <label>Password</label>
            <input
              type="password"
              minLength={6}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
            />

            {form.role === "agent" && (
              <>
                <label>Agency name</label>
                <input
                  type="text"
                  value={form.agencyName}
                  onChange={(e) => setForm({ ...form, agencyName: e.target.value })}
                  placeholder="Optional"
                />
                <label>Phone</label>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="Optional"
                />
                <p className="auth-hint">
                  Agent accounts need admin approval before you can log in — you'll get access once verified.
                </p>
              </>
            )}

            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? "Creating…" : form.role === "agent" ? "Apply as agent" : "Register"}
            </button>
            <p className="auth-switch">
              Already have an account? <Link to="/login">Log in</Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
