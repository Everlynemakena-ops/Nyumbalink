import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../AuthContext.jsx";
import { useTheme } from "./Theme.jsx";
import apiClient, { extractErrorMessage, getAuthToken } from "../api";

function formatKes(value) {
  return `KES ${Number(value || 0).toLocaleString("en-KE")}`;
}

function isPendingRequest(req) {
  const s = (req.raw_status || req.status || "").toLowerCase();
  return (
    s === "requested" ||
    s === "submitted" ||
    s === "under_review" ||
    s === "pending"
  );
}

function isApplicationRequest(req) {
  const kind = (req.kind || "").toLowerCase();
  const type = (req.request_type || "").toLowerCase();
  return kind === "application" || type.includes("application");
}

function normalizeMpesaPhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.startsWith("254") && digits.length === 12) return digits;
  if (
    (digits.startsWith("07") || digits.startsWith("01")) &&
    digits.length === 10
  ) {
    return `254${digits.slice(1)}`;
  }
  return "";
}

export default function LandlordDashboard() {
  const { user, isLandlord } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  const [availableBalance, setAvailableBalance] = useState(0);
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [isVerifiedLandlord, setIsVerifiedLandlord] = useState(
    Boolean(user?.is_verified || user?.verification_status === "approved")
  );
  const [verificationStatus, setVerificationStatus] = useState(
    user?.verification_status ||
      (user?.is_verified ? "approved" : "unverified")
  );
  const [defaultListingFee, setDefaultListingFee] = useState(500);
  const [listings, setListings] = useState([]);
  const [requests, setRequests] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [actionBanner, setActionBanner] = useState("");
  const [acceptingRequestId, setAcceptingRequestId] = useState(null);

  // STK Push listing fee state
  const [payingListingId, setPayingListingId] = useState(null);
  const [feePhoneInput, setFeePhoneInput] = useState(
    user?.phone_number || user?.phone || ""
  );
  const [submittingFeeId, setSubmittingFeeId] = useState(null);
  const [stkCheckoutId, setStkCheckoutId] = useState(null);
  const [stkStatus, setStkStatus] = useState("IDLE");
  const [stkError, setStkError] = useState("");

  // Cash out state
  const [payoutChannel, setPayoutChannel] = useState("mpesa");
  const [payoutAccount, setPayoutAccount] = useState(
    user?.phone_number || user?.phone || ""
  );
  const [bankName, setBankName] = useState("");
  const [cashOutAmount, setCashOutAmount] = useState("");
  const [cashOutMessage, setCashOutMessage] = useState("");
  const [cashOutError, setCashOutError] = useState("");
  const [cashingOut, setCashingOut] = useState(false);

  const [activeTab, setActiveTab] = useState("all");
  const [requestFilter, setRequestFilter] = useState("all");

  useEffect(() => {
    const profilePhone = user?.phone_number || user?.phone || "";
    if (payoutChannel === "mpesa" && profilePhone && !payoutAccount) {
      setPayoutAccount(profilePhone);
    }
    if (profilePhone && !feePhoneInput) {
      setFeePhoneInput(profilePhone);
    }
  }, [user, payoutChannel, payoutAccount, feePhoneInput]);

  const loadDashboardData = useCallback(async () => {
    if (!getAuthToken()) {
      setLoadError(
        "Please sign in with your landlord account to view live dashboard data."
      );
      return;
    }

    setLoadingData(true);
    setLoadError("");
    try {
      const res = await apiClient.get("/landlord/dashboard/");
      const data = res.data || {};
      setAvailableBalance(Number(data.available_balance || 0));
      setTotalRevenue(Number(data.total_revenue || 0));
      setIsVerifiedLandlord(Boolean(data.is_verified));
      setVerificationStatus(
        data.verification_status ||
          (data.is_verified ? "approved" : "unverified")
      );
      setDefaultListingFee(Number(data.default_listing_fee || 500));
      setListings(Array.isArray(data.listings) ? data.listings : []);
      setRequests(Array.isArray(data.requests) ? data.requests : []);
      setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
    } catch (err) {
      setLoadError(
        extractErrorMessage(
          err,
          "Could not load landlord data. Ensure /landlord/dashboard/ is configured."
        )
      );
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const handleAcceptRequest = async (req) => {
    if (!req?.id) return;
    const isApp = isApplicationRequest(req);
    const primaryEndpoint = isApp
      ? `/applications/${req.id}/accept/`
      : `/viewings/${req.id}/accept/`;
    const fallbackEndpoint = isApp
      ? `/applications/${req.id}/approve/`
      : `/viewings/${req.id}/confirm/`;
    const nextRawStatus = isApp ? "approved" : "confirmed";
    const nextDisplayStatus = isApp ? "Approved" : "Confirmed";

    setAcceptingRequestId(req.id);
    setLoadError("");
    try {
      try {
        await apiClient.post(primaryEndpoint, {});
      } catch (primaryErr) {
        const statusCode = primaryErr?.response?.status;
        if (statusCode === 404 || statusCode === 405) {
          await apiClient.post(fallbackEndpoint, {});
        } else {
          throw primaryErr;
        }
      }

      setRequests((prev) =>
        prev.map((item) =>
          String(item.id) === String(req.id)
            ? {
                ...item,
                status: nextDisplayStatus,
                raw_status: nextRawStatus,
              }
            : item
        )
      );
      setActionBanner(
        isApp
          ? `Rental application for "${req.property_title || "Property"}" accepted. House hunter can now proceed to move-in payment.`
          : `Viewing request for "${req.property_title || "Property"}" accepted.`
      );
      await loadDashboardData();
    } catch (err) {
      setLoadError(
        extractErrorMessage(err, "Could not accept this request.")
      );
    } finally {
      setAcceptingRequestId(null);
    }
  };

  const openPayFeeComposer = (house) => {
    setPayingListingId(house.id);
    setStkCheckoutId(null);
    setStkStatus("IDLE");
    setStkError("");
    setFeePhoneInput(
      (prev) => prev || user?.phone_number || user?.phone || ""
    );
  };

  const closePayFeeComposer = () => {
    setPayingListingId(null);
    setStkCheckoutId(null);
    setStkStatus("IDLE");
    setStkError("");
  };

  const handleTriggerListingStkPush = async (e, house) => {
    e.preventDefault();
    if (!house?.id) return;

    setStkError("");
    const formattedPhone = normalizeMpesaPhone(feePhoneInput);
    if (!formattedPhone) {
      setStkError(
        "Enter a valid phone number (e.g. 0712345678 or 254712345678)."
      );
      return;
    }

    setSubmittingFeeId(house.id);
    setStkStatus("WAITING_PIN");

    try {
      const res = await apiClient.post(
        `/properties/${house.id}/initiate_listing_fee_stk/`,
        {
          phone_number: formattedPhone,
          publish_now: true,
        }
      );
      const checkoutId =
        res.data?.checkout_request_id || res.data?.CheckoutRequestID;
      if (!checkoutId) {
        throw new Error("Missing checkout_request_id from STK Push response.");
      }
      setStkCheckoutId(checkoutId);
    } catch (err) {
      setStkStatus("FAILED");
      setStkError(
        extractErrorMessage(err, "Could not trigger M-Pesa STK Push.")
      );
    } finally {
      setSubmittingFeeId(null);
    }
  };

  useEffect(() => {
    if (stkStatus !== "WAITING_PIN" || !stkCheckoutId || !payingListingId) {
      return;
    }

    const timer = setInterval(async () => {
      try {
        const res = await apiClient.get(
          `/mpesa/listing-fee/status/${encodeURIComponent(stkCheckoutId)}/`
        );
        const paymentStatus = String(res.data?.status || "").toLowerCase();

        if (paymentStatus === "paid") {
          clearInterval(timer);
          const targetId = payingListingId;
          const nextPropStatus = res.data?.property_status || "available";
          const blockers = Array.isArray(res.data?.blockers)
            ? res.data.blockers
            : [];

          closePayFeeComposer();
          setListings((prev) =>
            prev.map((item) =>
              item.id === targetId
                ? {
                    ...item,
                    listing_fee_paid: true,
                    raw_status: nextPropStatus,
                    status:
                      nextPropStatus.charAt(0).toUpperCase() +
                      nextPropStatus.slice(1),
                    can_publish_live: blockers.length === 0,
                  }
                : item
            )
          );
          setActionBanner(
            nextPropStatus === "available"
              ? "M-Pesa payment confirmed! Your property is now published live."
              : blockers[0] || "M-Pesa listing fee payment confirmed."
          );
          loadDashboardData();
        } else if (paymentStatus === "failed") {
          clearInterval(timer);
          setStkStatus("FAILED");
          setStkError(
            "M-Pesa prompt was cancelled, declined, or timed out. Try again."
          );
        }
      } catch (err) {
        console.error("Polling error:", err);
      }
    }, 3000);

    return () => clearInterval(timer);
  }, [stkStatus, stkCheckoutId, payingListingId, loadDashboardData]);

  const activeListingsCount = useMemo(
    () =>
      listings.filter((item) => {
        const s = (item.raw_status || item.status || "").toLowerCase();
        return s === "available";
      }).length,
    [listings]
  );

  const openRequestsCount = useMemo(
    () => requests.filter(isPendingRequest).length,
    [requests]
  );

  const funnelStats = useMemo(() => {
    const viewingCount = requests.filter((r) => !isApplicationRequest(r)).length;
    const applicationCount = requests.filter(isApplicationRequest).length;
    const conversionRate =
      viewingCount > 0
        ? Math.min(100, Math.round((applicationCount / viewingCount) * 100))
        : 0;
    const depositPendingCount = requests.filter((r) => {
      const s = (r.raw_status || r.status || "").toLowerCase();
      return s === "approved" || s === "pending_deposit";
    }).length;
    const noShowCount = requests.filter((r) => {
      const s = (r.raw_status || r.status || "").toLowerCase();
      return s === "no_show";
    }).length;
    const vacantAlerts = listings.filter((item) => {
      const s = (item.raw_status || item.status || "").toLowerCase();
      const daysVacant = Number(item.days_vacant ?? item.vacancy_days ?? 0);
      return s === "available" && daysVacant >= 14;
    });
    return {
      viewingCount,
      applicationCount,
      conversionRate,
      depositPendingCount,
      noShowCount,
      vacantAlerts,
    };
  }, [requests, listings]);

  const propertyComparisons = useMemo(() => {
    return listings.map((house) => {
      const propId = String(house.id);
      const propRequests = requests.filter((r) => String(r.property) === propId);
      const viewings = propRequests.filter((r) => !isApplicationRequest(r)).length;
      const applications = propRequests.filter(isApplicationRequest).length;
      const daysVacant = Number(house.days_vacant ?? house.vacancy_days ?? 0);
      const rent = Number(house.monthly_rent || 0);
      return {
        id: house.id,
        title: house.title,
        status: house.status || house.raw_status || "Draft",
        rent,
        daysVacant,
        viewings,
        applications,
      };
    });
  }, [listings, requests]);

  const handleCashOutSubmit = (e) => {
    e.preventDefault();
    setCashOutError("");
    setCashOutMessage("");

    const amount = Number(cashOutAmount);
    const cleanAccount = payoutAccount.trim();

    if (!amount || amount <= 0) {
      setCashOutError("Enter a valid withdrawal amount in KES.");
      return;
    }
    if (amount < 500) {
      setCashOutError("Minimum cash-out amount is KES 500.");
      return;
    }
    if (amount > availableBalance) {
      setCashOutError("Amount exceeds your available balance.");
      return;
    }

    if (payoutChannel === "mpesa") {
      const kenyaPhoneRegex = /^(?:07|01)\d{8}$/;
      if (!kenyaPhoneRegex.test(cleanAccount.replace(/\s+/g, ""))) {
        setCashOutError(
          "Enter a valid 10-digit M-Pesa number (e.g. 0712345678)."
        );
        return;
      }
    } else if (!bankName.trim() || cleanAccount.length < 6) {
      setCashOutError("Enter both your bank name and valid account number.");
      return;
    }

    const destinationLabel =
      payoutChannel === "mpesa"
        ? `M-Pesa (${cleanAccount})`
        : `${bankName.trim()} (${cleanAccount})`;

    setCashingOut(true);
    const newTxn = {
      id: `TXN-${Math.floor(1000 + Math.random() * 9000)}`,
      date: new Date().toISOString().slice(0, 10),
      description: `${destinationLabel} Cash Out`,
      amount_kes: -amount,
      status: "Recorded",
    };

    setAvailableBalance((prev) => prev - amount);
    setTransactions((prev) => [newTxn, ...prev]);
    setCashOutAmount("");
    setCashOutMessage(`${formatKes(amount)} recorded for ${destinationLabel}.`);
    setCashingOut(false);
  };

  const toggleListingStatus = async (house, forcedStatus = null) => {
    const currentRaw = (house.raw_status || house.status || "").toLowerCase();
    const nextRaw =
      forcedStatus || (currentRaw === "available" ? "inactive" : "available");
    const labelMap = {
      available: "Available",
      reserved: "Reserved",
      occupied: "Occupied",
      inactive: "Inactive",
      paused: "Paused",
    };
    const nextLabel = labelMap[nextRaw] || "Updated";

    if (nextRaw === "available") {
      const feeIsPaid = Boolean(house.listing_fee_paid);
      const verified = house.is_landlord_verified ?? isVerifiedLandlord;
      if (!verified || !feeIsPaid) {
        const reasons = [];
        if (!verified) reasons.push("credentials must be approved");
        if (!feeIsPaid) {
          reasons.push(
            `listing fee (${formatKes(house.listing_fee_amount || defaultListingFee)}) must be paid`
          );
        }
        setLoadError(
          `Cannot publish "${house.title}" live yet: ${reasons.join(" and ")}.`
        );
        return;
      }
    }

    setLoadError("");
    setListings((prev) =>
      prev.map((item) =>
        item.id === house.id
          ? { ...item, status: nextLabel, raw_status: nextRaw }
          : item
      )
    );

    try {
      const res = await apiClient.patch(`/landlord/listings/${house.id}/`, {
        status: nextRaw,
      });
      if (res?.data) {
        setListings((prev) =>
          prev.map((item) =>
            item.id === house.id ? { ...item, ...res.data } : item
          )
        );
      }
      setActionBanner(`${house.title || "Listing"} marked as ${nextLabel}.`);
    } catch (err) {
      setLoadError(
        extractErrorMessage(err, "Could not update listing status.")
      );
      loadDashboardData();
    }
  };

  const filteredTransactions = transactions.filter((txn) => {
    const amt = Number(txn.amount_kes ?? txn.amountKes ?? 0);
    if (activeTab === "inflows") return amt > 0;
    if (activeTab === "cashouts") return amt < 0;
    return true;
  });

  const filteredRequests = requests.filter((req) => {
    if (requestFilter === "viewings") return !isApplicationRequest(req);
    if (requestFilter === "applications") return isApplicationRequest(req);
    return true;
  });

  const displayName = user?.username || user?.email || "Landlord";
  const verificationBadgeLabel = isVerifiedLandlord
    ? "Verified Landlord"
    : verificationStatus === "pending"
    ? "Verification Pending"
    : verificationStatus === "rejected"
    ? "Verification Rejected"
    : "Verification Required";

  const chartRows =
    propertyComparisons.length > 0
      ? propertyComparisons
      : [
          {
            id: "landlord-overview",
            title: "All Properties",
            viewings: funnelStats.viewingCount,
            applications: funnelStats.applicationCount,
            daysVacant: 0,
          },
        ];

  const maxChartVal = Math.max(
    1,
    ...chartRows.flatMap((r) => [r.viewings, r.applications, r.daysVacant])
  );
  const barMaxH = 88;
  const baseY = 112;
  const colStep = 92;
  const svgWidth = Math.max(360, chartRows.length * colStep + 36);

  const viewFill = isDark ? "#fda4af" : "#7a1c31";
  const appFill = isDark ? "#4ade80" : "#16a34a";
  const vacFill = isDark ? "#fbbf24" : "#d97706";
  const textFill = isDark ? "#e2e8f0" : "#334155";
  const axisFill = isDark ? "#3f3f46" : "#d9c8ce";

  return (
    <div
      className={`nyumba-landlord-dash py-4 pb-5 ${
        isDark ? "nyumba-dash--dark" : "nyumba-dash--light"
      }`}
    >
      <style>{`
        .nyumba-landlord-dash {
          --burgundy: #7a1c31;
          --burgundy-dark: #5c1324;
          --burgundy-light: #992640;
          min-height: 100vh;
          background-color: var(--page-bg);
          color: var(--text-main);
        }
        .nyumba-dash--light {
          --page-bg: #f3ecee;
          --surface-card: #fcf9fa;
          --surface-subtle: #f5eff1;
          --border-subtle: #dccdd2;
          --text-main: #0f172a;
          --text-muted: #475569;
          --input-bg: #f8f4f5;
          --input-border: #c2b2b8;
          --accent-text: #7a1c31;
        }
        .nyumba-dash--dark {
          --page-bg: #111114;
          --surface-card: #18181b;
          --surface-subtle: #222226;
          --border-subtle: #33333a;
          --text-main: #f8fafc;
          --text-muted: #cbd5e1;
          --input-bg: #222226;
          --input-border: #475569;
          --accent-text: #fda4af;
        }
        .nyumba-dash-card {
          background-color: var(--surface-card);
          border: 1px solid var(--border-subtle);
          border-radius: 1rem;
          color: var(--text-main);
        }
        .nyumba-dash-subtle {
          background-color: var(--surface-subtle);
          border: 1px solid var(--border-subtle);
          color: var(--text-main);
        }
        .nyumba-dash-muted {
          color: var(--text-muted);
        }
        .nyumba-dash-accent {
          color: var(--accent-text);
        }
        .nyumba-dash-btn-primary {
          background: linear-gradient(135deg, var(--burgundy-light), var(--burgundy-dark));
          border: none;
          color: #ffffff;
          font-weight: 600;
          border-radius: 0.65rem;
        }
        .nyumba-dash-btn-secondary {
          background-color: var(--surface-subtle);
          border: 1.5px solid var(--input-border);
          color: var(--text-main);
          font-weight: 600;
          border-radius: 0.65rem;
        }
        .nyumba-dash-input {
          border-radius: 0.65rem;
          border: 1.5px solid var(--input-border);
          background-color: var(--input-bg);
          color: var(--text-main);
        }
        .nyumba-dash-table th,
        .nyumba-dash-table td {
          background-color: transparent;
          color: var(--text-main);
          border-bottom-color: var(--border-subtle);
        }
        .nyumba-dash-table th {
          color: var(--text-muted);
          font-size: 0.78rem;
          text-transform: uppercase;
        }
      `}</style>

      <div className="container">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
          <div>
            <span className="small fw-bold text-uppercase d-block nyumba-dash-accent">
              {isLandlord ? verificationBadgeLabel : "Landlord Portal"}
            </span>
            <h1 className="h4 mb-0 fw-bold">Welcome back, {displayName}</h1>
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            <button
              type="button"
              onClick={loadDashboardData}
              className="btn nyumba-dash-btn-secondary btn-sm px-3 py-2"
              disabled={loadingData}
            >
              {loadingData ? "Syncing..." : "Refresh"}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="btn nyumba-dash-btn-secondary btn-sm px-3 py-2"
            >
              {isDark ? "Light Mode" : "Dark Mode"}
            </button>
            <Link
              to="/landlord/add-property"
              className="btn nyumba-dash-btn-secondary btn-sm px-3 py-2"
            >
              {isVerifiedLandlord ? "+ List Property" : "Verify & List Property"}
            </Link>
            <a
              href="#cash-out-panel"
              className="btn nyumba-dash-btn-primary btn-sm px-3 py-2"
            >
              Cash Out Revenue
            </a>
          </div>
        </div>

        {loadError && (
          <div className="alert alert-danger py-2 px-3 small mb-4" role="alert">
            {loadError}
          </div>
        )}

        {actionBanner && (
          <div
            className="alert alert-success py-2 px-3 small mb-4 d-flex justify-content-between align-items-center"
            role="status"
          >
            <span>{actionBanner}</span>
            <button
              type="button"
              className="btn-close btn-sm"
              aria-label="Dismiss"
              onClick={() => setActionBanner("")}
            />
          </div>
        )}

        <section className="row g-3 mb-4" aria-label="Dashboard overview">
          <div className="col-sm-6 col-lg-3">
            <div className="card nyumba-dash-card p-3 h-100">
              <div className="small nyumba-dash-muted">Total Revenue</div>
              <div className="h5 fw-bold mt-1 mb-0 nyumba-dash-accent">
                {formatKes(totalRevenue)}
              </div>
            </div>
          </div>
          <div className="col-sm-6 col-lg-3">
            <div className="card nyumba-dash-card p-3 h-100">
              <div className="small nyumba-dash-muted">Available to Cash Out</div>
              <div className="h5 fw-bold mt-1 mb-0">
                {formatKes(availableBalance)}
              </div>
            </div>
          </div>
          <div className="col-sm-6 col-lg-3">
            <div className="card nyumba-dash-card p-3 h-100">
              <div className="small nyumba-dash-muted">Active Listings</div>
              <div className="h5 fw-bold mt-1 mb-0">
                {activeListingsCount}{" "}
                <span className="small fw-normal nyumba-dash-muted">
                  / {listings.length} total
                </span>
              </div>
            </div>
          </div>
          <div className="col-sm-6 col-lg-3">
            <div className="card nyumba-dash-card p-3 h-100">
              <div className="small nyumba-dash-muted">Open Requests</div>
              <div className="h5 fw-bold mt-1 mb-0">
                {openRequestsCount}{" "}
                <span className="small fw-normal nyumba-dash-muted">
                  ({funnelStats.viewingCount} views / {funnelStats.applicationCount} apps)
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="card nyumba-dash-card p-4 mb-4" aria-label="My listings">
          <h2 className="h6 fw-bold mb-3">My Properties &amp; Listing Fee Status</h2>
          {listings.length === 0 ? (
            <p className="small nyumba-dash-muted mb-0">
              No properties found yet. Click &ldquo;+ List Property&rdquo; to create one.
            </p>
          ) : (
            <div className="table-responsive">
              <table className="table nyumba-dash-table align-middle mb-0">
                <thead>
                  <tr>
                    <th>Property</th>
                    <th>Status</th>
                    <th>Listing Fee</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {listings.map((house) => {
                    const isPaid = Boolean(house.listing_fee_paid);
                    const feeAmount = house.listing_fee_amount || defaultListingFee;
                    const isLive =
                      (house.raw_status || house.status || "").toLowerCase() ===
                      "available";

                    return (
                      <tr key={house.id}>
                        <td>
                          <div className="fw-semibold">{house.title}</div>
                          <small className="nyumba-dash-muted">
                            {formatKes(house.monthly_rent)}/mo
                          </small>

                          {payingListingId === house.id && (
                            <div className="mt-2 p-3 rounded nyumba-dash-subtle">
                              <div className="fw-semibold small mb-2">
                                Pay Listing Fee ({formatKes(feeAmount)}) via M-Pesa STK Push
                              </div>

                              {stkStatus === "WAITING_PIN" ? (
                                <div className="d-flex align-items-center justify-content-between gap-2">
                                  <div className="d-flex align-items-center gap-2">
                                    <span
                                      className="spinner-border spinner-border-sm nyumba-dash-accent"
                                      role="status"
                                    />
                                    <span className="small">
                                      Prompt sent to <strong>{feePhoneInput}</strong>. Enter your M-Pesa PIN on your phone to publish automatically.
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    className="btn btn-sm nyumba-dash-btn-secondary"
                                    onClick={closePayFeeComposer}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <form
                                  onSubmit={(e) =>
                                    handleTriggerListingStkPush(e, house)
                                  }
                                  className="row g-2 align-items-end"
                                >
                                  <div className="col-sm-7">
                                    <label className="form-label small mb-1">
                                      M-Pesa Phone Number
                                    </label>
                                    <input
                                      type="tel"
                                      className="form-control form-control-sm nyumba-dash-input"
                                      placeholder="0712345678 or 254712345678"
                                      value={feePhoneInput}
                                      onChange={(e) =>
                                        setFeePhoneInput(e.target.value)
                                      }
                                      required
                                    />
                                  </div>
                                  <div className="col-sm-5 d-flex gap-2">
                                    <button
                                      type="submit"
                                      className="btn btn-sm nyumba-dash-btn-primary w-100"
                                      disabled={submittingFeeId === house.id}
                                    >
                                      {submittingFeeId === house.id
                                        ? "Sending..."
                                        : "Send M-Pesa Prompt"}
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-sm nyumba-dash-btn-secondary"
                                      onClick={closePayFeeComposer}
                                    >
                                      Close
                                    </button>
                                  </div>
                                  {stkError && (
                                    <div className="col-12">
                                      <div className="small text-danger fw-medium">
                                        {stkError}
                                      </div>
                                    </div>
                                  )}
                                </form>
                              )}
                            </div>
                          )}
                        </td>
                        <td>
                          <span className="badge bg-secondary">
                            {house.status || house.raw_status || "Draft"}
                          </span>
                        </td>
                        <td>
                          {isPaid ? (
                            <span className="badge bg-success">Paid</span>
                          ) : (
                            <span className="badge bg-warning text-dark">
                              Unpaid ({formatKes(feeAmount)})
                            </span>
                          )}
                        </td>
                        <td className="text-end">
                          <div className="d-inline-flex gap-2">
                            {!isPaid && (
                              <button
                                type="button"
                                className="btn btn-sm nyumba-dash-btn-primary"
                                onClick={() => openPayFeeComposer(house)}
                              >
                                Pay &amp; Publish
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-sm nyumba-dash-btn-secondary"
                              onClick={() => toggleListingStatus(house)}
                            >
                              {isLive ? "Unpublish" : "Publish"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="row g-4 mb-4" id="cash-out-panel">
          <div className="col-lg-6">
            <div className="card nyumba-dash-card p-4 h-100">
              <h2 className="h6 fw-bold mb-1">Cash Out Revenue</h2>
              <p className="small nyumba-dash-muted mb-3">
                Available: <strong>{formatKes(availableBalance)}</strong> | Total
                Earned: <strong>{formatKes(totalRevenue)}</strong> | Open Leads:{" "}
                <strong>{openRequestsCount}</strong> | Vacancy Alerts (14+d):{" "}
                <strong>{funnelStats.vacantAlerts.length}</strong>
              </p>

              {cashOutMessage && (
                <div className="alert alert-success py-2 px-3 small mb-3">
                  {cashOutMessage}
                </div>
              )}
              {cashOutError && (
                <div className="alert alert-danger py-2 px-3 small mb-3">
                  {cashOutError}
                </div>
              )}

              <form onSubmit={handleCashOutSubmit}>
                <div className="mb-3">
                  <label htmlFor="payoutChannel" className="form-label small fw-semibold">
                    Payout Method
                  </label>
                  <select
                    id="payoutChannel"
                    className="form-select nyumba-dash-input"
                    value={payoutChannel}
                    onChange={(e) => {
                      const next = e.target.value;
                      setPayoutChannel(next);
                      setPayoutAccount(
                        next === "mpesa"
                          ? user?.phone_number || user?.phone || ""
                          : ""
                      );
                    }}
                  >
                    <option value="mpesa">M-Pesa Mobile Money</option>
                    <option value="bank">Bank Transfer</option>
                  </select>
                </div>

                {payoutChannel === "mpesa" ? (
                  <div className="mb-3">
                    <label htmlFor="mpesaNumber" className="form-label small fw-semibold">
                      M-Pesa Phone Number
                    </label>
                    <input
                      id="mpesaNumber"
                      type="tel"
                      className="form-control nyumba-dash-input"
                      placeholder="0712345678"
                      value={payoutAccount}
                      onChange={(e) => setPayoutAccount(e.target.value)}
                      required
                    />
                  </div>
                ) : (
                  <>
                    <div className="mb-3">
                      <label htmlFor="bankName" className="form-label small fw-semibold">
                        Bank Name
                      </label>
                      <input
                        id="bankName"
                        type="text"
                        className="form-control nyumba-dash-input"
                        placeholder="e.g. KCB Bank, Equity Bank, Co-op Bank"
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="mb-3">
                      <label htmlFor="bankAccount" className="form-label small fw-semibold">
                        Account Number
                      </label>
                      <input
                        id="bankAccount"
                        type="text"
                        className="form-control nyumba-dash-input"
                        placeholder="Enter bank account number"
                        value={payoutAccount}
                        onChange={(e) => setPayoutAccount(e.target.value)}
                        required
                      />
                    </div>
                  </>
                )}

                <div className="mb-3">
                  <label htmlFor="cashOutAmount" className="form-label small fw-semibold">
                    Amount (KES)
                  </label>
                  <input
                    id="cashOutAmount"
                    type="number"
                    min="500"
                    className="form-control nyumba-dash-input"
                    placeholder="500"
                    value={cashOutAmount}
                    onChange={(e) => setCashOutAmount(e.target.value)}
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="btn nyumba-dash-btn-primary w-100 py-2"
                  disabled={cashingOut}
                >
                  {cashingOut ? "Processing..." : "Submit Cash Out"}
                </button>
              </form>
            </div>
          </div>

          <div className="col-lg-6">
            <div className="card nyumba-dash-card p-4 h-100">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <h2 className="h6 fw-bold mb-0">Transactions</h2>
                <div className="btn-group btn-group-sm">
                  <button
                    type="button"
                    className={`btn ${activeTab === "all" ? "nyumba-dash-btn-primary" : "nyumba-dash-btn-secondary"}`}
                    onClick={() => setActiveTab("all")}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    className={`btn ${activeTab === "inflows" ? "nyumba-dash-btn-primary" : "nyumba-dash-btn-secondary"}`}
                    onClick={() => setActiveTab("inflows")}
                  >
                    Inflows
                  </button>
                  <button
                    type="button"
                    className={`btn ${activeTab === "cashouts" ? "nyumba-dash-btn-primary" : "nyumba-dash-btn-secondary"}`}
                    onClick={() => setActiveTab("cashouts")}
                  >
                    Cashouts
                  </button>
                </div>
              </div>

              {filteredTransactions.length === 0 ? (
                <p className="small nyumba-dash-muted mb-0">
                  No transactions found for this filter.
                </p>
              ) : (
                <div className="table-responsive">
                  <table className="table nyumba-dash-table table-sm align-middle mb-0">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Description</th>
                        <th>Status</th>
                        <th className="text-end">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTransactions.map((txn, idx) => {
                        const amt = Number(txn.amount_kes ?? txn.amountKes ?? 0);
                        return (
                          <tr key={txn.id || idx}>
                            <td className="small nyumba-dash-muted">{txn.date || "—"}</td>
                            <td className="small fw-medium">{txn.description}</td>
                            <td>
                              <span className="badge bg-secondary">{txn.status || "Completed"}</span>
                            </td>
                            <td
                              className={`small fw-semibold text-end ${
                                amt >= 0 ? "text-success" : "text-danger"
                              }`}
                            >
                              {amt >= 0 ? `+${formatKes(amt)}` : `-${formatKes(Math.abs(amt))}`}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="row g-4">
          <div className="col-lg-6">
            <div className="card nyumba-dash-card p-4 h-100">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <h2 className="h6 fw-bold mb-0">Viewings &amp; Applications</h2>
                <div className="btn-group btn-group-sm">
                  <button
                    type="button"
                    className={`btn ${requestFilter === "all" ? "nyumba-dash-btn-primary" : "nyumba-dash-btn-secondary"}`}
                    onClick={() => setRequestFilter("all")}
                  >
                    All ({requests.length})
                  </button>
                  <button
                    type="button"
                    className={`btn ${requestFilter === "viewings" ? "nyumba-dash-btn-primary" : "nyumba-dash-btn-secondary"}`}
                    onClick={() => setRequestFilter("viewings")}
                  >
                    Views ({funnelStats.viewingCount})
                  </button>
                  <button
                    type="button"
                    className={`btn ${requestFilter === "applications" ? "nyumba-dash-btn-primary" : "nyumba-dash-btn-secondary"}`}
                    onClick={() => setRequestFilter("applications")}
                  >
                    Apps ({funnelStats.applicationCount})
                  </button>
                </div>
              </div>

              {filteredRequests.length === 0 ? (
                <p className="small nyumba-dash-muted mb-0">
                  No viewing requests or rental applications yet.
                </p>
              ) : (
                <div className="table-responsive">
                  <table className="table nyumba-dash-table table-sm align-middle mb-0">
                    <thead>
                      <tr>
                        <th>Type</th>
                        <th>Property</th>
                        <th>Requester</th>
                        <th>Status</th>
                        <th className="text-end">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRequests.slice(0, 8).map((req) => (
                        <tr key={req.id}>
                          <td className="small fw-semibold">
                            {req.request_type || (isApplicationRequest(req) ? "Rental Application" : "Viewing Request")}
                          </td>
                          <td className="small">{req.property_title || "Property"}</td>
                          <td className="small nyumba-dash-muted">
                            {req.requester_name || "House Hunter"}
                          </td>
                          <td>
                            <span className="badge bg-secondary">
                              {req.status || req.raw_status || "Pending"}
                            </span>
                          </td>
                          <td className="text-end">
                            {isPendingRequest(req) ? (
                              <button
                                type="button"
                                className="btn btn-sm nyumba-dash-btn-primary"
                                disabled={acceptingRequestId === req.id}
                                onClick={() => handleAcceptRequest(req)}
                              >
                                {acceptingRequestId === req.id
                                  ? "Accepting..."
                                  : "Accept"}
                              </button>
                            ) : (
                              <span className="small nyumba-dash-muted">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="col-lg-6">
            <div className="card nyumba-dash-card p-4 h-100">
              <h2 className="h6 fw-bold mb-3">Funnel &amp; Vacancy Comparisons</h2>

              <div className="p-3 rounded nyumba-dash-subtle mb-3">
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                  <div>
                    <div className="small fw-bold">
                      Funnel &amp; Vacancy Comparison Graph
                    </div>
                    <div className="small nyumba-dash-muted">
                      Conversion: <strong>{funnelStats.conversionRate}%</strong> &bull;
                      Deposits Due: <strong>{funnelStats.depositPendingCount}</strong> &bull;
                      No-Shows: <strong>{funnelStats.noShowCount}</strong> &bull;
                      14d+ Vacant: <strong>{funnelStats.vacantAlerts.length}</strong>
                    </div>
                  </div>
                  <div className="d-flex flex-wrap align-items-center gap-3 small">
                    <span className="d-inline-flex align-items-center gap-1">
                      <span
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: 2,
                          backgroundColor: viewFill,
                          display: "inline-block",
                        }}
                      />
                      Views
                    </span>
                    <span className="d-inline-flex align-items-center gap-1">
                      <span
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: 2,
                          backgroundColor: appFill,
                          display: "inline-block",
                        }}
                      />
                      Apps
                    </span>
                    <span className="d-inline-flex align-items-center gap-1">
                      <span
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: 2,
                          backgroundColor: vacFill,
                          display: "inline-block",
                        }}
                      />
                      Vacant (d)
                    </span>
                  </div>
                </div>

                <div className="mb-3">
                  <div className="d-flex justify-content-between small mb-1">
                    <span className="nyumba-dash-muted">Lead-to-Application Conversion</span>
                    <span className="fw-semibold">{funnelStats.conversionRate}%</span>
                  </div>
                  <div
                    className="progress"
                    style={{ height: 8, backgroundColor: axisFill }}
                  >
                    <div
                      className="progress-bar"
                      role="progressbar"
                      style={{
                        width: `${funnelStats.conversionRate}%`,
                        backgroundColor: viewFill,
                      }}
                      aria-valuenow={funnelStats.conversionRate}
                      aria-valuemin="0"
                      aria-valuemax="100"
                    />
                  </div>
                </div>

                <div className="overflow-auto">
                  <svg
                    viewBox={`0 0 ${svgWidth} 146`}
                    style={{
                      width: "100%",
                      minWidth: Math.min(svgWidth, chartRows.length * 84),
                      height: 146,
                      display: "block",
                    }}
                    role="img"
                    aria-label="Funnel and vacancy comparison graph"
                  >
                    <line
                      x1="16"
                      y1={baseY}
                      x2={svgWidth - 12}
                      y2={baseY}
                      stroke={axisFill}
                      strokeWidth="1"
                    />

                    {chartRows.map((row, i) => {
                      const x0 = 24 + i * colStep;
                      const hViews = Math.round((row.viewings / maxChartVal) * barMaxH);
                      const hApps = Math.round((row.applications / maxChartVal) * barMaxH);
                      const hVac = Math.round((row.daysVacant / maxChartVal) * barMaxH);

                      const yViews = baseY - hViews;
                      const yApps = baseY - hApps;
                      const yVac = baseY - hVac;

                      const shortName =
                        row.title.length > 13
                          ? `${row.title.slice(0, 12)}…`
                          : row.title;

                      return (
                        <g key={row.id}>
                          <rect
                            x={x0}
                            y={yViews}
                            width="16"
                            height={hViews}
                            rx="3"
                            fill={viewFill}
                          >
                            <title>{`${row.title} — Views: ${row.viewings}`}</title>
                          </rect>
                          <text
                            x={x0 + 8}
                            y={Math.max(11, yViews - 3)}
                            textAnchor="middle"
                            fontSize="9.5"
                            fontWeight="600"
                            fill={textFill}
                          >
                            {row.viewings}
                          </text>

                          <rect
                            x={x0 + 19}
                            y={yApps}
                            width="16"
                            height={hApps}
                            rx="3"
                            fill={appFill}
                          >
                            <title>{`${row.title} — Apps: ${row.applications}`}</title>
                          </rect>
                          <text
                            x={x0 + 27}
                            y={Math.max(11, yApps - 3)}
                            textAnchor="middle"
                            fontSize="9.5"
                            fontWeight="600"
                            fill={textFill}
                          >
                            {row.applications}
                          </text>

                          <rect
                            x={x0 + 38}
                            y={yVac}
                            width="16"
                            height={hVac}
                            rx="3"
                            fill={vacFill}
                          >
                            <title>{`${row.title} — Vacant: ${row.daysVacant}d`}</title>
                          </rect>
                          <text
                            x={x0 + 46}
                            y={Math.max(11, yVac - 3)}
                            textAnchor="middle"
                            fontSize="9.5"
                            fontWeight="600"
                            fill={textFill}
                          >
                            {row.daysVacant}d
                          </text>

                          <text
                            x={x0 + 27}
                            y={129}
                            textAnchor="middle"
                            fontSize="9.5"
                            fill={textFill}
                          >
                            {shortName}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>

              <div className="row g-2 mb-3">
                <div className="col-6 col-sm-3">
                  <div className="p-2 rounded nyumba-dash-subtle text-center">
                    <div className="small nyumba-dash-muted">Conversion</div>
                    <div className="fw-bold">{funnelStats.conversionRate}%</div>
                  </div>
                </div>
                <div className="col-6 col-sm-3">
                  <div className="p-2 rounded nyumba-dash-subtle text-center">
                    <div className="small nyumba-dash-muted">Deposits Due</div>
                    <div className="fw-bold">{funnelStats.depositPendingCount}</div>
                  </div>
                </div>
                <div className="col-6 col-sm-3">
                  <div className="p-2 rounded nyumba-dash-subtle text-center">
                    <div className="small nyumba-dash-muted">No-Shows</div>
                    <div className="fw-bold">{funnelStats.noShowCount}</div>
                  </div>
                </div>
                <div className="col-6 col-sm-3">
                  <div className="p-2 rounded nyumba-dash-subtle text-center">
                    <div className="small nyumba-dash-muted">14d+ Vacant</div>
                    <div className="fw-bold">{funnelStats.vacantAlerts.length}</div>
                  </div>
                </div>
              </div>

              {propertyComparisons.length === 0 ? (
                <p className="small nyumba-dash-muted mb-0">
                  Add properties to compare views, applications, rent, and vacancy days.
                </p>
              ) : (
                <div className="table-responsive">
                  <table className="table nyumba-dash-table table-sm align-middle mb-0">
                    <thead>
                      <tr>
                        <th>Property</th>
                        <th className="text-end">Rent</th>
                        <th className="text-end">Views</th>
                        <th className="text-end">Apps</th>
                        <th className="text-end">Vacant</th>
                      </tr>
                    </thead>
                    <tbody>
                      {propertyComparisons.map((item) => (
                        <tr key={item.id}>
                          <td className="small fw-semibold">{item.title}</td>
                          <td className="small text-end">{formatKes(item.rent)}</td>
                          <td className="small text-end">{item.viewings}</td>
                          <td className="small text-end">{item.applications}</td>
                          <td className="small text-end">{item.daysVacant}d</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}