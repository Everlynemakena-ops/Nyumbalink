import { useState } from "react";
import { useAuth } from "../AuthContext.jsx";
import { useToast } from "../ToastContext.jsx";
import { changePassword, updateProfile } from "../api.js";

export default function AccountSettings() {
  const { user, refreshUser, applyNewToken } = useAuth();
  const { showToast } = useToast();

  const [email, setEmail] = useState(user?.email || "");
  const [savingEmail, setSavingEmail] = useState(false);

  const [pwForm, setPwForm] = useState({ old_password: "", new_password: "", confirm: "" });
  const [changingPw, setChangingPw] = useState(false);

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    setSavingEmail(true);
    try {
      await updateProfile({ email });
      await refreshUser();
      showToast("Email updated.");
    } catch {
      showToast("Could not update your email.");
    } finally {
      setSavingEmail(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (pwForm.new_password !== pwForm.confirm) {
      showToast("New passwords don't match.");
      return;
    }
    setChangingPw(true);
    try {
      const data = await changePassword({
        old_password: pwForm.old_password,
        new_password: pwForm.new_password,
      });
      applyNewToken(data.token);
      setPwForm({ old_password: "", new_password: "", confirm: "" });
      showToast("Password updated.");
    } catch (err) {
      showToast(err?.response?.data?.detail || "Could not update your password.");
    } finally {
      setChangingPw(false);
    }
  };

  return (
    <div className="account-settings">
      <div className="account-settings__card">
        <h3>Email</h3>
        <form onSubmit={handleEmailSubmit} className="account-settings__form">
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          <button type="submit" className="btn-secondary" disabled={savingEmail}>
            {savingEmail ? "Saving…" : "Save email"}
          </button>
        </form>
      </div>

      <div className="account-settings__card">
        <h3>Change password</h3>
        <form onSubmit={handlePasswordSubmit} className="account-settings__form">
          <input
            type="password"
            placeholder="Current password"
            value={pwForm.old_password}
            onChange={(e) => setPwForm({ ...pwForm, old_password: e.target.value })}
            required
          />
          <input
            type="password"
            placeholder="New password"
            minLength={6}
            value={pwForm.new_password}
            onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })}
            required
          />
          <input
            type="password"
            placeholder="Confirm new password"
            minLength={6}
            value={pwForm.confirm}
            onChange={(e) => setPwForm({ ...pwForm, confirm: e.target.value })}
            required
          />
          <button type="submit" className="btn-secondary" disabled={changingPw}>
            {changingPw ? "Updating…" : "Update password"}
          </button>
        </form>
      </div>
    </div>
  );
}
