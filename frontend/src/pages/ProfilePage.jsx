import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext.jsx";
import { useToast } from "../ToastContext.jsx";
import { fetchMyInquiries } from "../api.js";
import AccountSettings from "../components/AccountSettings.jsx";

function MyInquiries() {
  const [inquiries, setInquiries] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMyInquiries()
      .then(setInquiries)
      .catch(() => setInquiries([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p className="muted">Loading…</p>;
  if (!inquiries.length) {
    return <p className="muted">You haven&apos;t contacted any agents yet.</p>;
  }

  return (
    <div className="inquiry-list">
      {inquiries.map((i) => (
        <div key={i.id} className="inquiry-card">
          <div className="inquiry-card__head">
            <Link to={`/properties/${i.property_id}`}>
              <strong>{i.property_title}</strong>
            </Link>
          </div>
          <p>{i.message}</p>
          {i.agent_response ? (
            <p className="inquiry-card__response">
              <strong>Agent replied:</strong> {i.agent_response}
            </p>
          ) : (
            <p className="muted">Awaiting a reply.</p>
          )}
        </div>
      ))}
    </div>
  );
}

export default function ProfilePage() {
  const { user, loading } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      showToast("Log in to view your profile.", {
        actionLabel: "Log in",
        onAction: () => navigate("/login"),
      });
      navigate("/login");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading]);

  if (loading || !user) return null;

  const isLandlordOrAgent = user.role === "landlord" || user.role === "agent";

  return (
    <div className="portal-dashboard">
      <div className="portal-dashboard__head d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div>
          <h1 className="mb-1">My profile</h1>
          <p className="muted mb-0">
            Manage your SMS &amp; WhatsApp alert preferences, account details, and{" "}
            {isLandlordOrAgent ? "verification status." : "inquiries."}
          </p>
        </div>
        <div className="d-flex gap-2">
          {user.role === "house_hunter" && (
            <Link to="/hunter-activity" className="btn btn-outline-secondary btn-sm">
              My Viewings &amp; Applications
            </Link>
          )}
          {isLandlordOrAgent && (
            <Link to="/agent-portal" className="btn btn-outline-secondary btn-sm">
              Landlord / Agent Portal
            </Link>
          )}
        </div>
      </div>

      <h2 className="portal-section-title">My inquiries</h2>
      <MyInquiries />

      <h2 className="portal-section-title">Account &amp; alert settings</h2>
      <AccountSettings />
    </div>
  );
}