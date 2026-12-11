import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../AuthContext.jsx";
import { useTheme } from "./Theme.jsx";

const HERO_SLIDES = [
  {
    image:
      "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80",
    title: "Modern 3-Bedroom Maisonette",
    location: "Kilimani, Nairobi",
    price: "KES 85,000 / mo",
    badge: "Verified Listing",
  },
  {
    image:
      "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80",
    title: "Sunlit 2-Bedroom Apartment",
    location: "Westlands, Nairobi",
    price: "KES 62,000 / mo",
    badge: "Free Viewing",
  },
  {
    image:
      "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80",
    title: "Contemporary Family Townhouse",
    location: "Runda & Kiambu Road",
    price: "KES 110,000 / mo",
    badge: "Move-In Ready",
  },
  {
    image:
      "https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1200&q=80",
    title: "Executive Studio & 1-Bed Suites",
    location: "Nyali, Mombasa",
    price: "KES 38,000 / mo",
    badge: "Clear Deposit Terms",
  },
];

export default function Homepage() {
  const { isAuthenticated, isLandlord, isHouseHunter } = useAuth();
  const { theme } = useTheme();

  const [activeSlide, setActiveSlide] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const interval = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 4500);
    return () => clearInterval(interval);
  }, [paused]);

  const prevSlide = () => {
    setActiveSlide((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  };

  const nextSlide = () => {
    setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length);
  };

  const getStartedTarget = !isAuthenticated
    ? "/register"
    : isLandlord
    ? "/landlord/dashboard"
    : isHouseHunter
    ? "/my-activity"
    : "/explore";

  const isDark = theme === "dark";

  const services = [
    {
      num: "01",
      title: "Text-Honest Listings",
      desc: "Clear written descriptions, unit types, monthly KES rent, and deposit terms.",
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
        </svg>
      ),
    },
    {
      num: "02",
      title: "Free Viewings",
      desc: "Schedule and track property visits before committing to a unit.",
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      ),
    },
    {
      num: "03",
      title: "Rental Applications",
      desc: "Submit rental applications digitally and track progress in one place.",
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
      ),
    },
    {
      num: "04",
      title: "Move-In Checklists",
      desc: "Verify keys, meters, and unit readiness together at move-in.",
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
        </svg>
      ),
    },
  ];

  return (
    <div className={`nyumba-home ${isDark ? "nyumba-home--dark" : "nyumba-home--light"}`}>
      <style>{`
        :root {
          --nyumba-burgundy: #7a1c31;
          --nyumba-burgundy-dark: #5c1324;
          --nyumba-burgundy-light: #992640;
          --nyumba-burgundy-rgb: 122, 28, 49;
        }
        .nyumba-home--light {
          --home-bg: #fcf9fa;
          --home-alt-bg: #ffffff;
          --home-card-bg: #ffffff;
          --home-text: #111827;
          --home-border: rgba(var(--nyumba-burgundy-rgb), 0.12);
          --home-shadow: 0 18px 40px -18px rgba(45, 10, 18, 0.14);
        }
        .nyumba-home--dark {
          --home-bg: #12090c;
          --home-alt-bg: #180d11;
          --home-card-bg: #1f1116;
          --home-text: #f9fafb;
          --home-border: rgba(255, 255, 255, 0.09);
          --home-shadow: 0 20px 44px -18px rgba(0, 0, 0, 0.6);
        }
        .nyumba-home {
          background-color: var(--home-bg);
          color: var(--home-text);
        }
        .nyumba-hero {
          position: relative;
          min-height: calc(100vh - 64px);
          background:
            radial-gradient(circle at 14% 20%, rgba(var(--nyumba-burgundy-rgb), 0.13), transparent 45%),
            radial-gradient(circle at 86% 80%, rgba(var(--nyumba-burgundy-rgb), 0.09), transparent 48%),
            var(--home-bg);
          border-bottom: 1px solid var(--home-border);
        }
        .nyumba-home--dark .nyumba-hero {
          background:
            radial-gradient(circle at 50% 30%, rgba(153, 38, 64, 0.28), transparent 58%),
            linear-gradient(180deg, #1b0c11 0%, #0f0709 100%);
        }
        .nyumba-eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0.4rem 0.9rem;
          border-radius: 999px;
          background-color: rgba(var(--nyumba-burgundy-rgb), 0.09);
          border: 1px solid rgba(var(--nyumba-burgundy-rgb), 0.2);
          font-size: 0.78rem;
          font-weight: 700;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          color: var(--home-text);
        }
        .nyumba-eyebrow-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background-color: var(--nyumba-burgundy);
        }
        .nyumba-cta-primary {
          background: linear-gradient(135deg, var(--nyumba-burgundy) 0%, var(--nyumba-burgundy-dark) 100%);
          border: none;
          color: #ffffff !important;
          border-radius: 0.85rem;
          padding: 0.82rem 1.65rem;
          font-weight: 600;
          box-shadow: 0 14px 28px -10px rgba(var(--nyumba-burgundy-rgb), 0.65);
          transition: transform 0.16s ease, box-shadow 0.16s ease, filter 0.16s ease;
        }
        .nyumba-cta-primary:hover {
          filter: brightness(1.07);
          transform: translateY(-2px);
          box-shadow: 0 18px 34px -10px rgba(var(--nyumba-burgundy-rgb), 0.72);
        }
        .nyumba-cta-secondary {
          background-color: var(--home-card-bg);
          border: 1.5px solid rgba(var(--nyumba-burgundy-rgb), 0.28);
          color: var(--home-text) !important;
          border-radius: 0.85rem;
          padding: 0.8rem 1.5rem;
          font-weight: 600;
          transition: all 0.16s ease;
        }
        .nyumba-cta-secondary:hover {
          border-color: var(--nyumba-burgundy);
          background-color: rgba(var(--nyumba-burgundy-rgb), 0.06);
        }
        .nyumba-hero-pills {
          display: flex;
          flex-wrap: wrap;
          gap: 0.55rem;
        }
        .nyumba-hero-pill {
          padding: 0.38rem 0.85rem;
          border-radius: 999px;
          background-color: var(--home-card-bg);
          border: 1px solid var(--home-border);
          font-size: 0.8rem;
          font-weight: 600;
          color: var(--home-text);
          box-shadow: 0 4px 12px -6px rgba(45, 10, 18, 0.12);
        }

        /* Hero Real Estate Carousel */
        .nyumba-carousel-frame {
          position: relative;
          border-radius: 1.5rem;
          overflow: hidden;
          aspect-ratio: 4 / 3;
          border: 1px solid rgba(var(--nyumba-burgundy-rgb), 0.18);
          box-shadow: 0 26px 55px -18px rgba(45, 10, 18, 0.28);
          background-color: #1f1116;
        }
        .nyumba-carousel-slide {
          position: absolute;
          inset: 0;
          opacity: 0;
          transform: scale(1.03);
          transition: opacity 0.65s ease, transform 0.85s ease;
          pointer-events: none;
        }
        .nyumba-carousel-slide.is-active {
          opacity: 1;
          transform: scale(1);
          pointer-events: auto;
        }
        .nyumba-carousel-slide img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .nyumba-carousel-gradient {
          position: absolute;
          inset: 0;
          background: linear-gradient(
            180deg,
            rgba(17, 24, 39, 0.08) 0%,
            rgba(17, 24, 39, 0.12) 48%,
            rgba(17, 24, 39, 0.78) 100%
          );
        }
        .nyumba-carousel-top-badge {
          position: absolute;
          top: 1rem;
          left: 1rem;
          padding: 0.36rem 0.8rem;
          border-radius: 999px;
          background-color: var(--nyumba-burgundy);
          color: #ffffff;
          font-size: 0.75rem;
          font-weight: 700;
          letter-spacing: 0.03em;
          box-shadow: 0 8px 18px -6px rgba(0, 0, 0, 0.45);
        }
        .nyumba-carousel-controls {
          position: absolute;
          top: 1rem;
          right: 1rem;
          display: flex;
          gap: 0.45rem;
          z-index: 3;
        }
        .nyumba-carousel-arrow {
          width: 36px;
          height: 36px;
          border-radius: 50%;
          border: 1px solid rgba(255, 255, 255, 0.35);
          background: rgba(255, 255, 255, 0.92);
          color: #111827;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: transform 0.15s ease, background-color 0.15s ease;
        }
        .nyumba-carousel-arrow:hover {
          background: #ffffff;
          transform: scale(1.06);
        }
        .nyumba-carousel-caption {
          position: absolute;
          left: 1rem;
          right: 1rem;
          bottom: 1rem;
          padding: 0.9rem 1.1rem;
          border-radius: 1rem;
          background: rgba(255, 255, 255, 0.95);
          backdrop-filter: blur(10px);
          -webkit-backdrop-filter: blur(10px);
          color: #111827;
          box-shadow: 0 12px 28px -10px rgba(0, 0, 0, 0.35);
          z-index: 2;
        }
        .nyumba-carousel-price {
          display: inline-block;
          padding: 0.3rem 0.72rem;
          border-radius: 0.6rem;
          background-color: rgba(var(--nyumba-burgundy-rgb), 0.11);
          color: #111827;
          font-weight: 800;
          font-size: 0.84rem;
          white-space: nowrap;
        }
        .nyumba-carousel-dots {
          display: flex;
          align-items: center;
          gap: 0.4rem;
        }
        .nyumba-carousel-dot {
          width: 8px;
          height: 8px;
          border-radius: 999px;
          border: none;
          padding: 0;
          background-color: rgba(17, 24, 39, 0.25);
          cursor: pointer;
          transition: width 0.25s ease, background-color 0.25s ease;
        }
        .nyumba-carousel-dot.is-active {
          width: 22px;
          background-color: var(--nyumba-burgundy);
        }

        .nyumba-section-alt {
          background-color: var(--home-alt-bg);
        }
        .nyumba-section-tag {
          display: inline-block;
          font-size: 0.75rem;
          font-weight: 800;
          letter-spacing: 0.09em;
          text-transform: uppercase;
          color: var(--home-text);
          border-bottom: 2.5px solid var(--nyumba-burgundy);
          padding-bottom: 2px;
          margin-bottom: 0.65rem;
        }
        .nyumba-feature-card {
          background-color: var(--home-card-bg);
          border: 1px solid var(--home-border);
          border-radius: 1.2rem;
          box-shadow: var(--home-shadow);
          transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
          position: relative;
          overflow: hidden;
        }
        .nyumba-feature-card::before {
          content: "";
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 3.5px;
          background: linear-gradient(90deg, var(--nyumba-burgundy), var(--nyumba-burgundy-light));
          opacity: 0.85;
        }
        .nyumba-feature-card:hover {
          transform: translateY(-4px);
          border-color: rgba(var(--nyumba-burgundy-rgb), 0.35);
        }
        .nyumba-icon-box {
          width: 44px;
          height: 44px;
          border-radius: 12px;
          background: linear-gradient(135deg, var(--nyumba-burgundy) 0%, var(--nyumba-burgundy-dark) 100%);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 8px 18px -6px rgba(var(--nyumba-burgundy-rgb), 0.55);
        }
        .nyumba-service-num {
          font-size: 0.78rem;
          font-weight: 800;
          letter-spacing: 0.06em;
          padding: 0.25rem 0.6rem;
          border-radius: 999px;
          background-color: rgba(var(--nyumba-burgundy-rgb), 0.1);
          color: var(--home-text);
        }
        .nyumba-contact-banner {
          background:
            radial-gradient(circle at 90% 20%, rgba(var(--nyumba-burgundy-rgb), 0.12), transparent 50%),
            var(--home-card-bg);
          border: 1px solid var(--home-border);
          border-radius: 1.35rem;
          box-shadow: var(--home-shadow);
        }
      `}</style>

      {/* Hero Section */}
      <section className="nyumba-hero d-flex align-items-center py-5">
        <div className="container py-3 py-lg-4">
          <div className="row align-items-center g-5">
            {/* Left Copy & CTA */}
            <div className="col-lg-6 text-center text-lg-start">
              <div className="mb-3">
                <span className="nyumba-eyebrow">
                  <span className="nyumba-eyebrow-dot" aria-hidden="true" />
                  <span>Kenya&apos;s Transparent Rental Platform</span>
                </span>
              </div>

              <h1
                className="fw-bold mb-3"
                style={{
                  fontSize: "clamp(2.35rem, 4.6vw, 3.85rem)",
                  lineHeight: 1.12,
                  letterSpacing: "-0.025em",
                }}
              >
                Your Rentals, Clearly
                <br />
                Delivered
              </h1>

              <p
                className="lead mb-4 mx-auto mx-lg-0"
                style={{
                  maxWidth: "540px",
                  fontSize: "1.06rem",
                  lineHeight: 1.65,
                }}
              >
                A transparent platform connecting house hunters and landlords across
                Kenya for clear KES pricing, free viewings, digital applications, and
                move-in checklists.
              </p>

              <div className="d-flex flex-column flex-sm-row justify-content-center justify-content-lg-start align-items-center gap-3 mb-4">
                <Link
                  to={getStartedTarget}
                  className="btn nyumba-cta-primary d-inline-flex align-items-center justify-content-center gap-2"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="22" y1="2" x2="11" y2="13" />
                    <polygon points="22 2 15 22 11 13 2 9 22 2" />
                  </svg>
                  <span>{isAuthenticated ? "Go to My Workspace" : "Get Started Today"}</span>
                </Link>

                {!isAuthenticated && (
                  <Link to="/login" className="btn nyumba-cta-secondary">
                    Sign In to Account
                  </Link>
                )}
              </div>

              <div className="nyumba-hero-pills justify-content-center justify-content-lg-start">
                <span className="nyumba-hero-pill">Clear KES Pricing</span>
                <span className="nyumba-hero-pill">100% Free Viewings</span>
                <span className="nyumba-hero-pill">Digital Applications</span>
                <span className="nyumba-hero-pill">Verified Handovers</span>
              </div>
            </div>

            {/* Right Real Estate Carousel */}
            <div className="col-lg-6">
              <div
                className="nyumba-carousel-frame"
                onMouseEnter={() => setPaused(true)}
                onMouseLeave={() => setPaused(false)}
                aria-roledescription="carousel"
                aria-label="Featured rental properties"
              >
                {HERO_SLIDES.map((slide, index) => (
                  <div
                    key={slide.title}
                    className={`nyumba-carousel-slide ${index === activeSlide ? "is-active" : ""}`}
                    aria-hidden={index !== activeSlide}
                  >
                    <img src={slide.image} alt={`${slide.title} in ${slide.location}`} />
                    <div className="nyumba-carousel-gradient" />
                    <span className="nyumba-carousel-top-badge">{slide.badge}</span>
                  </div>
                ))}

                <div className="nyumba-carousel-controls">
                  <button
                    type="button"
                    className="nyumba-carousel-arrow"
                    onClick={prevSlide}
                    aria-label="Previous property"
                  >
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="15 18 9 12 15 6" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="nyumba-carousel-arrow"
                    onClick={nextSlide}
                    aria-label="Next property"
                  >
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </button>
                </div>

                <div className="nyumba-carousel-caption">
                  <div className="d-flex align-items-start justify-content-between gap-2 mb-2">
                    <div>
                      <div className="fw-bold" style={{ fontSize: "0.98rem" }}>
                        {HERO_SLIDES[activeSlide].title}
                      </div>
                      <div className="small d-flex align-items-center gap-1">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#7a1c31" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                          <circle cx="12" cy="10" r="3" />
                        </svg>
                        <span>{HERO_SLIDES[activeSlide].location}</span>
                      </div>
                    </div>
                    <span className="nyumba-carousel-price">
                      {HERO_SLIDES[activeSlide].price}
                    </span>
                  </div>

                  <div className="d-flex align-items-center justify-content-between pt-1">
                    <div className="nyumba-carousel-dots" role="tablist" aria-label="Choose slide">
                      {HERO_SLIDES.map((slide, idx) => (
                        <button
                          key={slide.title}
                          type="button"
                          className={`nyumba-carousel-dot ${idx === activeSlide ? "is-active" : ""}`}
                          onClick={() => setActiveSlide(idx)}
                          aria-label={`View ${slide.title}`}
                          aria-selected={idx === activeSlide}
                        />
                      ))}
                    </div>
                    <span className="small fw-semibold">
                      {activeSlide + 1} / {HERO_SLIDES.length}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* About Us Section */}
      <section id="about" className="py-5">
        <div className="container py-4">
          <div className="row justify-content-center text-center mb-5">
            <div className="col-lg-8">
              <span className="nyumba-section-tag">Who We Are</span>
              <h2 className="fw-bold mb-3">About NyumbaLink</h2>
              <p className="mb-0" style={{ lineHeight: 1.7 }}>
                NyumbaLink brings clarity to renting in Kenya with honest
                written property details, monthly KES rates, free property
                viewings, digital rental applications, and move-in checklists.
              </p>
            </div>
          </div>

          <div className="row g-4">
            <div className="col-md-6">
              <div className="card h-100 nyumba-feature-card p-3 p-sm-4">
                <div className="card-body">
                  <div className="nyumba-icon-box mb-3" aria-hidden="true">
                    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="11" cy="11" r="8" />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" />
                    </svg>
                  </div>
                  <h4 className="h5 fw-bold mb-2">For House Hunters</h4>
                  <p className="small mb-0" style={{ lineHeight: 1.65 }}>
                    Compare clear unit terms in KES, request free viewings,
                    shortlist preferred units, submit rental applications
                    digitally, and complete a move-in checklist.
                  </p>
                </div>
              </div>
            </div>

            <div className="col-md-6">
              <div className="card h-100 nyumba-feature-card p-3 p-sm-4">
                <div className="card-body">
                  <div className="nyumba-icon-box mb-3" aria-hidden="true">
                    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 10.5L12 3l9 7.5" />
                      <path d="M5 9.5V20h14V9.5" />
                      <path d="M10 20v-6h4v6" />
                    </svg>
                  </div>
                  <h4 className="h5 fw-bold mb-2">For Landlords &amp; Property Managers</h4>
                  <p className="small mb-0" style={{ lineHeight: 1.65 }}>
                    Publish clear unit details and KES rent, review viewing
                    requests and applications, and verify keys, meters, and unit
                    handover items with incoming tenants.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Services Section */}
      <section id="services" className="py-5 nyumba-section-alt border-top border-bottom">
        <div className="container py-4">
          <div className="text-center mb-5">
            <span className="nyumba-section-tag">How It Works</span>
            <h2 className="fw-bold mb-2">Our Services</h2>
            <p className="mx-auto mb-0" style={{ maxWidth: "600px" }}>
              Everything needed for a straightforward viewing, application, and
              move-in process.
            </p>
          </div>

          <div className="row g-4">
            {services.map((srv) => (
              <div key={srv.num} className="col-md-6 col-lg-3">
                <div className="card h-100 nyumba-feature-card p-3">
                  <div className="card-body d-flex flex-column">
                    <div className="d-flex align-items-center justify-content-between mb-3">
                      <span className="nyumba-icon-box" aria-hidden="true">
                        {srv.icon}
                      </span>
                      <span className="nyumba-service-num">{srv.num}</span>
                    </div>
                    <h5 className="h6 fw-bold mb-2">{srv.title}</h5>
                    <p className="small mb-0" style={{ lineHeight: 1.6 }}>
                      {srv.desc}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="py-5">
        <div className="container py-4">
          <div className="nyumba-contact-banner p-4 p-md-5">
            <div className="row g-4 align-items-center">
              <div className="col-lg-7">
                <span className="nyumba-section-tag">Get in Touch</span>
                <h2 className="fw-bold mb-2">Contact Us</h2>
                <p className="mb-3" style={{ lineHeight: 1.65 }}>
                  Have questions about listings, viewings, rental applications, or
                  getting your property set up? Reach out to our team.
                </p>
                <div className="d-flex flex-column flex-sm-row gap-3 small">
                  <div>
                    <strong>Email:</strong> support@nyumbalink.co.ke
                  </div>
                  <div>
                    <strong>Coverage:</strong> Rental communities across Kenya
                  </div>
                </div>
              </div>

              <div className="col-lg-5 text-lg-end">
                <div className="d-flex flex-column flex-sm-row flex-lg-column align-items-lg-end gap-2">
                  <Link to={getStartedTarget} className="btn nyumba-cta-primary">
                    {isAuthenticated ? "Open Dashboard" : "Get Started Today"}
                  </Link>
                  {!isAuthenticated && (
                    <Link to="/login" className="btn nyumba-cta-secondary px-4">
                      Login
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="d-flex flex-column flex-sm-row justify-content-between align-items-center small gap-2 mt-4 pt-2">
            <span>© {new Date().getFullYear()} NyumbaLink. All rights reserved.</span>
            <span>Transparent Rentals • Free Viewings • Move-In Checklists</span>
          </div>
        </div>
      </section>
    </div>
  );
}