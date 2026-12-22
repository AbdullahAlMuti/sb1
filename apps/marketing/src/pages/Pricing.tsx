import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import PlanComparison from "@/components/PlanComparison";
import { GuideCarousel } from "@/components/Discovery";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { PlatformSelector, Interest } from "@/components/PlatformSelector";
import { platforms } from "@/config/platforms";
import { siteConfig } from "@/config/siteConfig";
import { track } from "@/lib/analytics";
import { useSeo, SITE_URL } from "@/lib/useSeo";
import "./selling.css";
import "./platform-layout.css";

export default function Pricing() {
  const [params] = useSearchParams();
  const query = params.get("platform");
  const platform = query === "both" || query === "shopify" ? query : "ebay";
  const [yearly, setYearly] = useState(false);
  useSeo({
    title: "Plans and pricing | SellerSuit",
    description:
      "Compare eBay plans and check availability for Shopify and the bundle.",
    canonical: SITE_URL + "/pricing",
  });
  useEffect(() => track("pricing_viewed", { platform }), [platform]);
  return (
    <div className="ss-site" data-platform={platform}>
      <Navbar />
      <main className="ss-pricing">
        <h1>
          {platform === "ebay"
            ? "Choose your eBay plan"
            : platforms[platform].name + " · Coming soon"}
        </h1>
        <p className="ss-lead">
          {platform === "ebay"
            ? "Try SellerSuit for $1 for seven days, or choose a subscription. All prices are in USD."
            : "Choose a platform to compare availability and request access."}
        </p>
        <PlatformSelector active={platform} pricing />
        {platform === "ebay" ? (
          <>
            <div
              className="ss-interval"
              role="group"
              aria-label="Billing interval"
            >
              {["Monthly", "Yearly"].map((name, i) => (
                <button
                  key={name}
                  aria-pressed={yearly === Boolean(i)}
                  onClick={() => {
                    setYearly(Boolean(i));
                    track("pricing_interval_toggle", {
                      interval: name.toLowerCase(),
                    });
                  }}
                >
                  {name}
                  {i === 1 && <span className="ss-save">Save 20%</span>}
                </button>
              ))}
            </div>
            {yearly && (
              <p className="ss-note">
                For annual billing, sign up and select Yearly on the plan screen
                before paying.
              </p>
            )}
            <div className="ss-plans">
              {siteConfig.pricing.tiers.map((tier) => {
                const annual = yearly && !tier.oneTime;
                const amount = annual ? tier.priceYearly : tier.priceMonthly;
                return (
                  <article key={tier.slug} data-tier={tier.slug}>
                    <h2>{tier.name}</h2>
                    <div>
                      <strong>
                        $
                        {amount.toLocaleString("en-US", {
                          minimumFractionDigits: Number.isInteger(amount)
                            ? 0
                            : 2,
                        })}
                      </strong>{" "}
                      {tier.oneTime
                        ? "for 7 days"
                        : annual
                          ? "/ year"
                          : "/ month"}
                    </div>
                    <p>
                      {tier.oneTime
                        ? "One-time payment"
                        : annual
                          ? "Billed annually"
                          : "Billed monthly"}
                    </p>
                    {annual && (
                      <p className="ss-annual">
                        Save ${(tier.priceMonthly * 12 - amount).toFixed(2)} per
                        year
                      </p>
                    )}
                    <ul>
                      {tier.features.map((f) => (
                        <li key={f}>
                          <Check size={17} aria-hidden />
                          {f}
                        </li>
                      ))}
                    </ul>
                    {/* Signup only persists plan tokens. Hand annual customers to the interval picker instead of starting a monthly checkout. */}
                    <Link
                      className={
                        "ss-button " + (tier.oneTime ? "ss-primary" : "")
                      }
                      to={annual ? "/signup" : tier.cta.href}
                      onClick={() =>
                        track(tier.cta.event, {
                          platform,
                          plan: tier.slug,
                          interval: tier.oneTime
                            ? "one_time"
                            : annual
                              ? "yearly"
                              : "monthly",
                        })
                      }
                    >
                      {annual ? "Sign up to select yearly" : tier.cta.label}
                    </Link>
                  </article>
                );
              })}
            </div>
            <PlanComparison yearly={yearly} />
            <p className="ss-note">
              Each new listing uses one credit. Review the final price at
              checkout. Manage subscriptions in your billing portal.
            </p>
            <Link className="ss-text" to="/contact">
              Questions about plans? Contact us →
            </Link>
            <GuideCarousel />
            <div className="ss-faq mx-auto mt-14">
              <h2>Billing questions</h2>
              <details>
                <summary>Does the trial renew automatically?</summary>
                <p>
                  No. The $1 trial is a one-time purchase. Select a subscription
                  to continue after seven days.
                </p>
              </details>
              <details>
                <summary>How do annual savings work?</summary>
                <p>
                  Annual billing costs 20% less than twelve monthly payments.
                  Select Yearly after signup to confirm your plan and total.
                </p>
              </details>
              <details>
                <summary>Can I use the same plan for both stores?</summary>
                <p>
                  Current plans cover eBay. The combined workspace is still in
                  development.
                </p>
              </details>
            </div>
          </>
        ) : (
          <>
            <p className="ss-lead">
              Pricing and checkout are not available yet. Request a launch
              update by email.
            </p>
            <Interest platform={platform} />
            <Link className="ss-text" to={platforms[platform].path}>
              See the preview →
            </Link>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
