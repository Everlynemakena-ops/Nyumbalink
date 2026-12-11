import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import api from "../api.js";
import { useTheme } from "./Theme.jsx";

export default function MoveInPaymentPage() {
  const { applicationId } = useParams();
  const location = useLocation();
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const [application, setApplication] = useState(
    location.state?.application || null
  );
  const [loadingApp, setLoadingApp] = useState(
    Boolean(applicationId && !location.state?.application)
  );

  const [selectedBills, setSelectedBills] = useState({
    deposit: true,
    rent: true,
    water: true,
    electricity: true,
    garbage: true,
  });

  const [amounts, setAmounts] = useState({
    deposit: 10000,
    rent: 0,
    water: 500,
    electricity: 1000,
    garbage: 300,
  });

  const [phoneNumber, setPhoneNumber] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [checkoutId, setCheckoutId] = useState(null);
  const [paymentStatus, setPaymentStatus] = useState("IDLE");
  const [receiptNumber, setReceiptNumber] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  useEffect(() => {
    if (application) {
      const prop =
        application.property_detail ||
        application.property_details ||
        application.property ||
        {};
      const resolvedRent = Number(
        application.agreed_rent ??
          prop.monthly_rent ??
          prop.rent ??
          10000
      );
      setAmounts((prev) => ({
        deposit: Number(
          application.agreed_deposit ??
            prop.deposit_amount ??
            resolvedRent ??
            prev.deposit
        ),
        rent: resolvedRent,
        water: Number(prop.water_fee ?? prev.water),
        electricity: Number(prop.electricity_fee ?? prev.electricity),
        garbage: Number(prop.garbage_fee ?? prev.garbage),
      }));
      setLoadingApp(false);
      return;
    }

    if (!applicationId) {
      setLoadingApp(false);
      return;
    }

    let active = true;
    (async () => {
      try {
        const res = await api.get(`/applications/${applicationId}/`);
        if (active) setApplication(res.data);
      } catch {
        // Handled gracefully below
      } finally {
        if (active) setLoadingApp(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [application, applicationId]);

  const billItems = [
    {
      key: "deposit",
      label: "Security Deposit",
      description: "Refundable move-in security deposit for new tenants",
    },
    {
      key: "rent",
      label: "Monthly Rent",
      description: "First month house rent",
    },
    {
      key: "water",
      label: "Water Bill / Deposit",
      description: "Initial water connection & usage",
    },
    {
      key: "electricity",
      label: "Electricity (KPLC / Token)",
      description: "Initial power allocation / meter charge",
    },
    {
      key: "garbage",
      label: "Garbage Collection",
      description: "Monthly waste management fee",
    },
  ];

  const totalAmount = useMemo(() => {
    return billItems.reduce((sum, item) => {
      if (!selectedBills[item.key]) return sum;
      return sum + (Number(amounts[item.key]) || 0);
    }, 0);
  }, [selectedBills, amounts]);

  const toggleBill = (key) => {
    setSelectedBills((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleAmountChange = (key, value) => {
    const clean = Math.max(0, Number(value) || 0);
    setAmounts((prev) => ({ ...prev, [key]: clean }));
  };

  useEffect(() => {
    if (!checkoutId || paymentStatus !== "PENDING") return;

    let attempts = 0;
    const timer = setInterval(async () => {
      attempts += 1;
      try {
        const res = await api.get(`/payments/mpesa/status/${checkoutId}/`);
        const next = res.data.status;
        setPaymentStatus(next);

        if (next === "COMPLETED") {
          setReceiptNumber(res.data.mpesa_receipt_number || "");
          setStatusMessage(
            "Move-in payment confirmed! Your receipt has been recorded."
          );
          clearInterval(timer);
        } else if (next === "CANCELLED") {
          setStatusMessage("You cancelled the M-Pesa prompt on your phone.");
          clearInterval(timer);
        } else if (next === "FAILED") {
          setStatusMessage(
            res.data.result_desc || "M-Pesa payment failed. Please try again."
          );
          clearInterval(timer);
        } else if (attempts >= 24) {
          setStatusMessage(
            "Still awaiting Safaricom confirmation. If you entered your PIN, check again shortly."
          );
          clearInterval(timer);
        }
      } catch {
        // Retry on brief network blip
      }
    }, 3000);

    return () => clearInterval(timer);
  }, [checkoutId, paymentStatus]);

  const handleMakePayment = async (e) => {
    e.preventDefault();
    if (totalAmount < 1) {
      setPaymentStatus("FAILED");
      setStatusMessage(
        "Select at least one bill item with an amount above KES 0."
      );
      return;
    }

    setSubmitting(true);
    setStatusMessage("");
    setReceiptNumber("");

    const paidLabels = billItems
      .filter((b) => selectedBills[b.key] && amounts[b.key] > 0)
      .map((b) => b.label)
      .join(", ");

    const prop =
      application?.property_detail ||
      application?.property_details ||
      application?.property ||
      {};
    const targetAppId = applicationId || application?.id || null;

    try {
      if (targetAppId) {
        const res = await api.post(
          `/applications/${targetAppId}/move-in-payment/`,
          {
            phone_number: phoneNumber,
            amount: totalAmount,
            reference_code:
              receiptNumber ||
              `MOVEIN-${Date.now().toString().slice(-8)}`,
            items: paidLabels,
          }
        );

        if (res.data?.application) {
          setApplication(res.data.application);
        }
        setReceiptNumber(
          res.data?.checklist?.deposit_receipt_reference ||
            res.data?.mpesa_receipt_number ||
            ""
        );
        setPaymentStatus("COMPLETED");
        setStatusMessage(
          res.data?.detail ||
            "Move-in payment confirmed! Your deposit and move-in are now recorded."
        );
        return;
      }

      const res = await api.post("/payments/mpesa/stk-push/", {
        phone_number: phoneNumber,
        amount: totalAmount,
        property_id: prop.id || application?.property || null,
        purpose: "BOOKING",
        account_reference: "NYUMBA-MOVE",
        transaction_desc: `Move-In: ${paidLabels}`.slice(0, 50),
      });

      setCheckoutId(res.data.checkout_request_id);
      setPaymentStatus("PENDING");
      setStatusMessage(
        res.data.customer_message ||
          "M-Pesa prompt sent! Enter your PIN on your phone to complete payment."
      );
    } catch (err) {
      setPaymentStatus("FAILED");
      setStatusMessage(
        err.response?.data?.detail ||
          "Could not initiate M-Pesa payment. Check your number and try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const prop =
    application?.property_detail ||
    application?.property_details ||
    application?.property ||
    {};
  const selectedCount = billItems.filter((item) => selectedBills[item.key]).length;

  const pageBg = isDark ? "#1a1016" : "#f7f4f6";
  const pageText = isDark ? "#f9fafb" : "#111827";
  const pageSubText = isDark ? "#e5dce1" : "#1f2937";
  const cardBg = isDark ? "#261720" : "#ffffff";
  const cardText = isDark ? "#f9fafb" : "#111827";
  const cardSubText = isDark ? "#e2d4dc" : "#1f2937";
  const billRowBg = isDark ? "#1f121a" : "#fcfafb";
  const billRowActiveBg = isDark ? "#311d29" : "#ffffff";
  const billRowBorder = isDark ? "rgba(255, 255, 255, 0.12)" : "#e6dbe0";
  const totalBarBg = isDark ? "#2f1b27" : "#f9f4f6";
  const inputBg = isDark ? "#1b1017" : "#fcfafb";
  const inputFocusBg = isDark ? "#24151e" : "#ffffff";
  const inputBorder = isDark ? "rgba(255, 255, 255, 0.2)" : "#d9c8d0";
  const addonBg = isDark ? "#392230" : "#f4eef1";

  const themeStyles = (
    <style>{`
      :root {
        --nyumba-mulberry: #882d52;
        --nyumba-mulberry-dark: #6c2140;
        --nyumba-mulberry-light: #a33b67;
        --nyumba-mulberry-rgb: 136, 45, 82;
        --nyumba-dark-text: #f9fafb;
        --nyumba-dark-subtext: #e2d4dc;
        --nyumba-light-text: #111827;
        --nyumba-light-subtext: #1f2937;
      }
      .nyumba-movein-page {
        background-color: ${pageBg};
        min-height: 90vh;
        color: ${pageText};
      }
      .nyumba-movein-page h1,
      .nyumba-movein-page h2,
      .nyumba-movein-page h3,
      .nyumba-movein-page h4,
      .nyumba-movein-page h5,
      .nyumba-movein-page p,
      .nyumba-movein-page label,
      .nyumba-movein-page span,
      .nyumba-movein-page div,
      .nyumba-movein-page a,
      .nyumba-movein-page button {
        color: inherit;
      }
      .nyumba-movein-page a:hover,
      .nyumba-movein-page a:focus,
      .nyumba-movein-page button:hover,
      .nyumba-movein-page button:focus,
      .nyumba-movein-page .btn:hover,
      .nyumba-movein-page .btn:focus,
      .nyumba-movein-page .btn:active {
        transform: none !important;
        filter: none !important;
        opacity: 1 !important;
      }
      .nyumba-header-subcopy {
        color: ${pageSubText} !important;
      }
      .nyumba-card-subcopy {
        color: ${cardSubText} !important;
      }
      .nyumba-section-eyebrow {
        display: inline-flex;
        align-items: center;
        gap: 0.45rem;
        padding: 0.3rem 0.78rem;
        border-radius: 999px;
        background-color: ${isDark ? "rgba(163, 59, 103, 0.24)" : "rgba(var(--nyumba-mulberry-rgb), 0.09)"};
        border: 1px solid ${isDark ? "rgba(255, 255, 255, 0.22)" : "rgba(var(--nyumba-mulberry-rgb), 0.24)"};
        font-size: 0.7rem;
        font-weight: 800;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: ${pageText} !important;
      }
      .nyumba-eyebrow-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background-color: ${isDark ? "#f472b6" : "var(--nyumba-mulberry-light)"};
      }
      .nyumba-panel-card {
        background-color: ${cardBg};
        color: ${cardText};
        border-radius: 1.15rem;
        border: 1px solid ${isDark ? "rgba(255, 255, 255, 0.14)" : "rgba(var(--nyumba-mulberry-rgb), 0.16)"};
        box-shadow: 0 12px 28px -16px rgba(var(--nyumba-mulberry-rgb), 0.18);
        position: relative;
        overflow: hidden;
      }
      .nyumba-panel-card::before {
        content: "";
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 3.5px;
        background: linear-gradient(90deg, var(--nyumba-mulberry), var(--nyumba-mulberry-light));
      }
      .nyumba-step-badge {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        border-radius: 999px;
        background: linear-gradient(135deg, var(--nyumba-mulberry-light) 0%, var(--nyumba-mulberry) 100%);
        color: #ffffff !important;
        font-size: 0.8rem;
        font-weight: 800;
        flex-shrink: 0;
      }
      .nyumba-bill-row {
        border-radius: 0.9rem;
        border: 1px solid ${billRowBorder};
        background-color: ${billRowBg};
        color: ${cardText};
        padding: 0.95rem 1rem;
      }
      .nyumba-bill-row.active-bill {
        border-color: ${isDark ? "rgba(244, 114, 182, 0.45)" : "rgba(var(--nyumba-mulberry-rgb), 0.36)"};
        background-color: ${billRowActiveBg};
      }
      .nyumba-total-bar {
        border-radius: 0.95rem;
        background-color: ${totalBarBg};
        color: ${cardText};
        border: 1.5px solid ${isDark ? "rgba(244, 114, 182, 0.35)" : "rgba(var(--nyumba-mulberry-rgb), 0.25)"};
        padding: 1rem 1.2rem;
      }
      .nyumba-input {
        border-radius: 0.7rem;
        border-color: ${inputBorder};
        background-color: ${inputBg};
        color: ${cardText} !important;
        font-size: 0.92rem;
        padding: 0.54rem 0.8rem;
      }
      .nyumba-input::placeholder {
        color: ${cardSubText};
        opacity: 0.8;
      }
      .nyumba-input:focus {
        background-color: ${inputFocusBg};
        color: ${cardText} !important;
        border-color: ${isDark ? "#f472b6" : "var(--nyumba-mulberry-light)"};
        box-shadow: 0 0 0 0.2rem rgba(var(--nyumba-mulberry-rgb), 0.2);
      }
      .nyumba-input-addon {
        border-radius: 0.7rem 0 0 0.7rem;
        border-color: ${inputBorder};
        background-color: ${addonBg};
        color: ${cardText} !important;
        font-weight: 700;
        font-size: 0.82rem;
      }
      .nyumba-check-input {
        width: 1.15em;
        height: 1.15em;
        border-color: ${isDark ? "rgba(244, 114, 182, 0.65)" : "rgba(var(--nyumba-mulberry-rgb), 0.45)"};
      }
      .nyumba-check-input:checked {
        background-color: var(--nyumba-mulberry);
        border-color: var(--nyumba-mulberry);
      }
      .nyumba-outline-btn,
      .nyumba-outline-btn:hover,
      .nyumba-outline-btn:focus,
      .nyumba-outline-btn:active {
        background-color: ${cardBg} !important;
        border: 1px solid ${isDark ? "rgba(255, 255, 255, 0.25)" : "rgba(var(--nyumba-mulberry-rgb), 0.3)"} !important;
        color: ${cardText} !important;
        border-radius: 0.7rem;
        font-weight: 600;
        padding: 0.45rem 0.9rem;
      }
      .nyumba-primary-btn,
      .nyumba-primary-btn:hover,
      .nyumba-primary-btn:focus,
      .nyumba-primary-btn:active,
      .nyumba-primary-btn:disabled {
        background: linear-gradient(135deg, var(--nyumba-mulberry-light) 0%, var(--nyumba-mulberry) 100%) !important;
        border: none !important;
        color: #ffffff !important;
        border-radius: 0.75rem;
        font-weight: 700;
        padding: 0.65rem 1.15rem;
        box-shadow: 0 8px 18px -8px rgba(var(--nyumba-mulberry-rgb), 0.45) !important;
      }
      .nyumba-primary-btn span,
      .nyumba-primary-btn:hover span,
      .nyumba-primary-btn:focus span,
      .nyumba-primary-btn:disabled span {
        color: #ffffff !important;
      }
      .nyumba-bright-success {
        background: linear-gradient(135deg, #ecfdf5 0%, #a7f3d0 100%) !important;
        border: 2px solid #10b981 !important;
        border-left: 6px solid #059669 !important;
        border-radius: 0.9rem;
        padding: 0.95rem 1.15rem;
        box-shadow: 0 10px 24px -10px rgba(16, 185, 129, 0.4);
        color: var(--nyumba-light-text) !important;
        font-weight: 600;
      }
      .nyumba-bright-success div,
      .nyumba-bright-success strong {
        color: var(--nyumba-light-text) !important;
      }
      .nyumba-bright-info {
        background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%) !important;
        border: 2px solid #34d399 !important;
        border-left: 6px solid #10b981 !important;
        border-radius: 0.9rem;
        padding: 0.95rem 1.15rem;
        color: var(--nyumba-light-text) !important;
        font-weight: 600;
      }
      .nyumba-bright-info div,
      .nyumba-bright-info strong {
        color: var(--nyumba-light-text) !important;
      }
      .nyumba-bright-error {
        background: linear-gradient(135deg, #fffbeb 0%, #fde68a 100%) !important;
        border: 2px solid #f59e0b !important;
        border-left: 6px solid #d97706 !important;
        border-radius: 0.9rem;
        padding: 0.95rem 1.15rem;
        box-shadow: 0 10px 24px -10px rgba(245, 158, 11, 0.35);
        color: var(--nyumba-light-text) !important;
        font-weight: 700;
      }
      .nyumba-bright-error div,
      .nyumba-bright-error strong {
        color: var(--nyumba-light-text) !important;
      }
      .nyumba-spinner {
        color: ${isDark ? "#f472b6" : "var(--nyumba-mulberry)"} !important;
      }
    `}</style>
  );

  return (
    <div className="py-4 py-lg-5 nyumba-movein-page">
      {themeStyles}
      <div className="container" style={{ maxWidth: "840px" }}>
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div>
            <span className="nyumba-section-eyebrow mb-2">
              <span className="nyumba-eyebrow-dot" aria-hidden="true" />
              <span>Move-In Checkout</span>
            </span>
            <h1 className="h3 fw-bold mb-1">
              Move-In Deposit, Rent &amp; Utility Payments
            </h1>
            {prop.title && (
              <p className="small nyumba-header-subcopy mb-0">
                Approved Property: <strong>{prop.title}</strong>
              </p>
            )}
          </div>

          <Link to="/my-activity" className="btn nyumba-outline-btn btn-sm">
            &larr; Back to Viewings &amp; Applications
          </Link>
        </div>

        {loadingApp ? (
          <div className="card nyumba-panel-card">
            <div className="card-body text-center py-5">
              <div className="spinner-border nyumba-spinner" role="status" />
              <p className="fw-semibold mt-2 mb-0">Loading move-in details...</p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleMakePayment}>
            <div className="card nyumba-panel-card mb-4">
              <div className="card-body p-4 p-sm-5">
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-1">
                  <div className="d-flex align-items-center gap-2">
                    <span className="nyumba-step-badge">1</span>
                    <h2 className="h5 fw-bold mb-0">
                      Select Move-In Charges (KES)
                    </h2>
                  </div>
                  <span className="small fw-bold nyumba-card-subcopy">
                    {selectedCount} of {billItems.length} selected
                  </span>
                </div>

                <p className="small nyumba-card-subcopy mb-4">
                  Tick the deposit and utility items you are paying now and confirm the KES amounts.
                </p>

                <div className="d-flex flex-column gap-3">
                  {billItems.map((item) => {
                    const checked = selectedBills[item.key];
                    return (
                      <div
                        key={item.key}
                        className={`nyumba-bill-row d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3 ${
                          checked ? "active-bill" : ""
                        }`}
                      >
                        <div className="form-check mb-0">
                          <input
                            className="form-check-input nyumba-check-input"
                            type="checkbox"
                            id={`bill-${item.key}`}
                            checked={checked}
                            onChange={() => toggleBill(item.key)}
                          />
                          <label
                            className="form-check-label fw-bold ms-1"
                            htmlFor={`bill-${item.key}`}
                          >
                            {item.label}
                          </label>
                          <div className="small nyumba-card-subcopy ms-1 mt-1">
                            {item.description}
                          </div>
                        </div>

                        <div style={{ width: "185px" }}>
                          <div className="input-group input-group-sm">
                            <span className="input-group-text nyumba-input-addon">
                              KES
                            </span>
                            <input
                              type="number"
                              min="0"
                              className="form-control nyumba-input text-end fw-bold"
                              disabled={!checked}
                              value={amounts[item.key]}
                              onChange={(e) =>
                                handleAmountChange(item.key, e.target.value)
                              }
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="nyumba-total-bar d-flex justify-content-between align-items-center mt-4">
                  <div>
                    <div className="fw-bold fs-5">Total Payable</div>
                    <div className="small nyumba-card-subcopy">
                      Includes selected move-in charges
                    </div>
                  </div>
                  <span className="fw-bold fs-4">
                    KES {totalAmount.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            <div className="card nyumba-panel-card">
              <div className="card-body p-4 p-sm-5">
                <div className="d-flex align-items-center gap-2 mb-1">
                  <span className="nyumba-step-badge">2</span>
                  <h2 className="h5 fw-bold mb-0">
                    Pay via M-Pesa Express (STK Push)
                  </h2>
                </div>

                <p className="small nyumba-card-subcopy mb-4">
                  Enter your Safaricom M-Pesa number below and click{" "}
                  <strong>Make Payment</strong> to receive the PIN prompt.
                </p>

                <div className="row g-3 align-items-end">
                  <div className="col-md-7">
                    <label
                      htmlFor="mpesaPhoneNumber"
                      className="form-label small fw-bold"
                    >
                      M-Pesa Phone Number
                    </label>
                    <input
                      id="mpesaPhoneNumber"
                      type="tel"
                      className="form-control nyumba-input"
                      placeholder="e.g. 0712345678"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      required
                    />
                  </div>

                  <div className="col-md-5">
                    <button
                      type="submit"
                      disabled={
                        submitting ||
                        paymentStatus === "PENDING" ||
                        totalAmount < 1
                      }
                      className="btn nyumba-primary-btn w-100"
                    >
                      <span>
                        {submitting
                          ? "Sending M-Pesa Prompt..."
                          : paymentStatus === "PENDING"
                          ? "Waiting for M-Pesa PIN..."
                          : `Make Payment (KES ${totalAmount.toLocaleString()})`}
                      </span>
                    </button>
                  </div>
                </div>

                {statusMessage && (
                  <div
                    className={`mt-4 mb-0 small ${
                      paymentStatus === "COMPLETED"
                        ? "nyumba-bright-success"
                        : paymentStatus === "FAILED" ||
                          paymentStatus === "CANCELLED"
                        ? "nyumba-bright-error"
                        : "nyumba-bright-info"
                    }`}
                    role="alert"
                  >
                    <div>{statusMessage}</div>
                    {receiptNumber && (
                      <div className="mt-1">
                        <strong>M-Pesa Receipt Number:</strong> {receiptNumber}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}