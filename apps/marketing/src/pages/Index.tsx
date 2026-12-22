import { useEffect } from "react";
import { ArrowRight, ChevronDown, ArrowDown, Check } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { SellerVisual, Tour } from "@/components/SellerTour";
import {
  SellerPath,
  MarketReport,
  GuideCarousel,
  ClosingOffer,
} from "@/components/Discovery";
import SellerDemo from "@/components/SellerDemo";
import { Interest, PlatformSelector } from "@/components/PlatformSelector";
import { track } from "@/lib/analytics";
import { SITE_URL, useSeo } from "@/lib/useSeo";
import "./selling.css";
import "./platform-layout.css";

import { platforms, type Platform } from "@/config/platforms";
import { pages } from "@/config/landing.mjs";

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
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const section =
      document.getElementById(hash.slice(1)) ?? document.getElementById("how");
    section?.scrollIntoView({ block: "start" });
  }, [hash, platform]);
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
          <div className="ss-split">
            <div id="interest">
              <Link
                className="ss-badge"
                to={
                  upcoming ? "/pricing?platform=" + platform : "/ebay#dashboard"
                }
              >
                {upcoming
                  ? "Coming soon · Preview only"
                  : platform
                    ? "eBay seller tools"
                    : "SellerSuit for eBay"}
                <ArrowRight size={15} />
              </Link>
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
              {!upcoming && (
                <div className="ss-checks">
                  <span>
                    <Check />
                    10 listings
                  </span>
                  <span>
                    <Check />
                    10 AI credits
                  </span>
                  <span>
                    <Check />
                    Bulk listing
                  </span>
                </div>
              )}
            </div>
            <SellerVisual platform={platform ?? "ebay"} />
          </div>
        </section>
        <div className="ss-directory">
          <span>Explore SellerSuit</span>
          <PlatformSelector active={platform ?? null} />
        </div>
        <SellerPath key={mode} platform={platform} />
        <Tour key={mode + hash} platform={platform ?? "ebay"} hash={hash} />
        <section id="dashboard" className="ss-sample">
          <h2>
            {upcoming
              ? "Explore the planned workspace"
              : "Try the eBay dashboard"}
          </h2>
          <p>Switch views to explore an example with sample data.</p>
          <SellerDemo key={mode} platform={platform ?? "ebay"} />
        </section>
        <MarketReport />
        <GuideCarousel />
        <section className="ss-section">
          <h2>
            {upcoming
              ? "Explore related tools"
              : "Free tools and seller guides"}
          </h2>
          <div className="ss-steps">
            {[
              [
                "/tools",
                "Title & keyword tools",
                "Organize descriptive phrases and check the length of a listing title.",
              ],
              [
                "/calculator",
                "Profit calculator",
                "Estimate profit after shipping and marketplace fees.",
              ],
              [
                "/blog",
                "Seller guides",
                "Read practical guides to sourcing, listing and managing orders.",
              ],
            ].map(([url, label, body]) => (
              <article key={url}>
                <h3>{label}</h3>
                <p>{body}</p>
                <Link to={url} className="ss-text">
                  Explore {label.toLowerCase()} →
                </Link>
              </article>
            ))}
          </div>
        </section>
        <section className="ss-section ss-faq">
          <h2>Before you get started</h2>
          {(upcoming
            ? [
                faq[0],
                [
                  "How do I request access?",
                  "Use the email button above and send the prefilled message. We can then contact you about availability.",
                ],
                [
                  "Does the eBay trial include this?",
                  "No. These tools are in development. There is no charge to request an update.",
                ],
              ]
            : faq
          ).map(([q, a]) => (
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
        <ClosingOffer preview={upcoming} />
      </main>
      <Footer />
    </div>
  );
}
