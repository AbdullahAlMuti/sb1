import { useEffect } from "react";
import {
  ArrowRight,
  ChevronDown,
  ArrowDown,
  Search,
  Package,
  ShoppingCart,
} from "lucide-react";
import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import SellerDemo from "@/components/SellerDemo";
import { Interest, PlatformSelector } from "@/components/PlatformSelector";
import { track } from "@/lib/analytics";
import { SITE_URL, useSeo } from "@/lib/useSeo";
import "./selling.css";

import { platforms, type Platform } from "@/config/platforms";
import { pages } from "@/config/landing.mjs";

const steps = [
  [
    Search,
    "Import product details",
    "Use the Chrome extension to bring titles, photos and options into your draft from Amazon or Walmart.",
  ],
  [
    Package,
    "Check the numbers",
    "Review your SKU, shipping costs and estimated fees. Set a price and check the draft before publishing on eBay.",
  ],
  [
    ShoppingCart,
    "Follow each order",
    "See which listings are active and which orders still need shipping from your eBay dashboard.",
  ],
] as const;
const faq = [
  [
    "What can I use today?",
    "eBay listing and order tools are available now. Shopify and the combined plan are in development. You can request an email update on either preview page.",
  ],
  [
    "Do I need a Chrome extension?",
    "Use the SellerSuit extension to import product details. Manage listings and orders in the web dashboard. Access to seller tools requires a plan.",
  ],
  [
    "How are listing credits used?",
    "Creating a new listing uses one listing credit. Check your available balance in the dashboard before creating a batch.",
  ],
  [
    "How does the trial work?",
    "The eBay trial costs $1 for seven days. It’s a one-time payment. Choose a paid plan to continue after it ends.",
  ],
];
export default function Index({ platform }: { platform?: Platform }) {
  const mode = platform ?? "home";
  const page = pages[mode];
  const upcoming = platform === "both" || platform === "shopify";
  useSeo({
    title: page.title,
    description: page.text,
    canonical: SITE_URL + (platform ? platforms[platform].path : ""),
  });
  useEffect(() => {
    track("landing_viewed", { platform: mode });
  }, [mode]);
  return (
    <div className="ss-site" data-platform={mode}>
      <Navbar />
      <main>
        <section className="ss-hero">
          <svg
            className="ss-waves"
            aria-hidden="true"
            viewBox="0 0 1440 820"
            preserveAspectRatio="none"
          >
            {Array.from({ length: 19 }, (_, i) => (
              <path
                key={i}
                d={`M-50 ${195 + i * 15} C245 ${202 + i * 6} 225 ${655 - i * 8} 750 647 S1120 ${218 + i * 7} 1490 ${177 + i * 16}`}
                fill="none"
                stroke="currentColor"
              />
            ))}
          </svg>
          <PlatformSelector active={platform ?? null} />
          {upcoming && <p className="ss-status">Coming soon · Preview only</p>}
          <h1>
            {page.headline}
            <span>{page.accent}</span>
          </h1>
          <p className="ss-lead">{page.text}</p>
          {upcoming ? (
            <Interest platform={platform} />
          ) : (
            <div className="ss-actions">
              <Link
                className="ss-button ss-primary"
                to="/signup?plan=trial"
                onClick={() => track("cta_plan_trial", { source: mode })}
              >
                Start $1 eBay trial <ArrowRight size={18} />
              </Link>
              <a
                className="ss-button"
                href="#how"
                onClick={() => track("how_selected", { platform: mode })}
              >
                How it works <ArrowDown size={17} />
              </a>
            </div>
          )}
          {upcoming ? (
            <Link className="ss-text" to="/ebay">
              Explore eBay tools available now →
            </Link>
          ) : (
            <p className="ss-note">
              7 days · One-time payment ·{" "}
              <Link to="/pricing?platform=ebay">Compare plans</Link>
            </p>
          )}
          <SellerDemo key={mode} platform={platform ?? "ebay"} />
        </section>
        {!upcoming && (
          <section className="ss-section" id="how">
            <h2>From product page to eBay order</h2>
            <div className="ss-steps">
              {steps.map(([Icon, title, copy], i) => (
                <article key={title}>
                  <div className="flex items-center justify-between">
                    <Icon size={25} aria-hidden />
                    <span>0{i + 1}</span>
                  </div>
                  <h3>{title}</h3>
                  <p>{copy}</p>
                </article>
              ))}
            </div>
            <Link to="/calculator" className="ss-text">
              Try the profit calculator →
            </Link>
          </section>
        )}
        <section className="ss-section ss-faq">
          <h2>Before you get started</h2>
          {faq.slice(0, upcoming ? 1 : faq.length).map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <ChevronDown size={18} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
          {upcoming ? (
            <Link className="ss-text" to="/contact">
              Contact the team →
            </Link>
          ) : (
            <Link
              className="ss-button ss-primary"
              to="/pricing?platform=ebay"
              onClick={() => track("pricing_selected", { source: mode })}
            >
              Compare eBay plans <ArrowRight size={18} />
            </Link>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}
