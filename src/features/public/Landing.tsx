import { Link } from "react-router-dom";
import {
  ArrowRight,
  CirclePlay,
  Users,
  Wallet,
  ScanLine,
  Bell,
  ChartNoAxesCombined,
  Building2,
  ChevronDown,
  Menu,
  CalendarDays,
  Plus,
  Check,
  MapPin,
} from "lucide-react";
import { Brand, Button, Menu as Dropdown, Status, Profile } from "@/ui";
import { primary } from "@/app/modules";
import { Metrics, ChartPanel } from "../dashboard/Overview";
const links = { Features: "/#features", "How it works": "/#how", FAQ: "/#faq" };
const features = [
  [
    Users,
    "Member records",
    "Find a member, check their plan and see when they last visited.",
  ],
  [
    ScanLine,
    "Quick attendance",
    "Keep the front desk moving with QR scans or manual check-ins.",
  ],
  [
    Wallet,
    "Fees and receipts",
    "Track partial payments, outstanding fees and expenses together.",
  ],
  [
    Bell,
    "Timely reminders",
    "See renewals and follow up with a personal WhatsApp message.",
  ],
  [
    ChartNoAxesCombined,
    "Business reports",
    "Compare visits and collections across the week.",
  ],
  [
    Building2,
    "Branches and staff",
    "Give your team access to the locations they manage.",
  ],
] as const;
const faq = [
  [
    "Can I try GymOS now?",
    "Yes. Open the dashboard demo to explore sample data. Sign up to set up your own gym when authentication is configured.",
  ],
  [
    "Will GymOS work on my phone?",
    "The preview works in your mobile browser, on a tablet or on a desktop. No app download is needed.",
  ],
  [
    "Can I manage more than one branch?",
    "Branch switching and separate staff permissions are planned for gyms with multiple locations.",
  ],
  [
    "Does GymOS take online payments?",
    "No. The planned pilot will record cash, UPI and bank payments collected directly by your gym.",
  ],
];
function Preview() {
  return (
    <section
      id="preview"
      aria-label="Dashboard preview with demonstration data"
      className="frame"
    >
      <div className="sample">
        <div className="sample-side">
          <Brand />
          {primary.map(([path, label, Icon]) => (
            <Link to={"/demo/" + path} key={path}>
              <Icon />
              {label}
            </Link>
          ))}
        </div>
        <div className="sample-body">
          <div className="sample-bar">
            <span className="gym">
              <Building2 />
              Pulse Fitness <ChevronDown size={14} />
            </span>
            <Status tone="neutral">Demo data</Status>
            <Link
              aria-label="Preview notifications"
              to="/demo/notifications"
              className="bell"
            >
              <Bell />
            </Link>
            <span className="avatar">AS</span>
          </div>
          <div className="sample-content">
            <div className="sample-heading">
              <h2>Overview</h2>
              <span className="date">
                <CalendarDays />
                24 Dec 2026
              </span>
              <Button asChild>
                <Link to="/demo/members">
                  <Plus />
                  Add member
                </Link>
              </Button>
            </div>
            <Metrics />
            <div className="trends">
              <ChartPanel preview />
              <section className="card list">
                <h2>Recent activity</h2>
                <Profile name="Aarav Shah" note="Checked in · 9:42 AM" />
                <Profile name="Priya Nair" note="Renewed · 9:28 AM" />
                <Profile name="Kabir Rao" note="Payment due · 9:10 AM" />
              </section>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
function Start() {
  return (
    <Button asChild size="lg">
      <Link to="/register">
        Get started <ArrowRight />
      </Link>
    </Button>
  );
}
export default function Landing() {
  return (
    <>
      <title>GymOS | Gym management made simple</title>
      <header className="site-header">
        <div className="wrap">
          <Brand />
          <nav aria-label="Main">
            {Object.entries(links).map(([label, url]) => (
              <a href={url} key={label}>
                {label}
              </a>
            ))}
          </nav>
          <div className="header-actions">
            <Link to="/login">Log in</Link>
            <Start />
            <div className="mobile-menu">
              <Dropdown
                trigger={
                  <Button aria-label="Navigation" variant="ghost" size="icon">
                    <Menu />
                  </Button>
                }
                items={{ ...links, "Get started": "/register" }}
              />
            </div>
          </div>
        </div>
      </header>
      <main id="content" tabIndex={-1}>
        <div className="intro">
          <div className="hero">
            <div className="eyebrow">
              <MapPin size={15} /> Built for gyms in India
            </div>
            <h1>
              Gym management,
              <br />
              <em>made simple.</em>
            </h1>
            <p>
              Manage members, track attendance, and stay on top of payments. All
              in one easy-to-use dashboard.
            </p>
            <div className="hero-actions">
              <Start />
              <Button asChild size="lg" variant="outline">
                <Link to="/demo/dashboard">
                  <CirclePlay />
                  View demo
                </Link>
              </Button>
            </div>
          </div>
          <Preview />
        </div>
        <section className="wrap block-section" id="features">
          <span className="kicker">Features</span>
          <h2>Less admin. More time for members.</h2>
          <p>A look at what’s planned for your gym.</p>
          <div className="features">
            {features.map(([Icon, title, body]) => (
              <article key={title}>
                <span className="tile mint">
                  <Icon />
                </span>
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </section>
        <section id="how">
          <div className="wrap block-section">
            <span className="kicker">How it works</span>
            <h2>From first sign-up to renewal</h2>
            <div className="features">
              {["Set up your gym", "Add your members", "Run your day"].map(
                (title, i) => (
                  <article key={title}>
                    <span className="step">0{i + 1}</span>
                    <h3>{title}</h3>
                    <p>
                      {
                        [
                          "Choose your branch, plans and staff roles.",
                          "Register a member and select a plan with clear dates and fees.",
                          "Check visits, review collections and see who needs a follow-up.",
                        ][i]
                      }
                    </p>
                  </article>
                ),
              )}
            </div>
            <Link className="text-link" to="/demo/dashboard">
              <Check />
              Explore the demo <ArrowRight />
            </Link>
          </div>
        </section>
        <section id="faq" className="wrap block-section">
          <h2>Frequently asked questions</h2>
          {faq.map(([q, answer]) => (
            <details key={q}>
              <summary>
                {q}
                <ChevronDown />
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </section>
      </main>
      <footer>
        <div className="wrap">
          <Brand />
          <Link to="/demo/dashboard">Dashboard demo</Link>
          <Link to="/login">Log in</Link>
          <Link to="/register">Get started</Link>
        </div>
      </footer>
    </>
  );
}
