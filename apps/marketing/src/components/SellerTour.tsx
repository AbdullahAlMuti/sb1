import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Package,
  Search,
  TrendingUp,
} from "lucide-react";
import { track } from "@/lib/analytics";
import type { Platform } from "@/config/platforms";

const tours = {
  ebay: [
    [
      "sourcing",
      "Product sourcing",
      "Start with the supplier page",
      "Compare the cost of the item and shipping before investing time in a listing.",
      "Open profit calculator",
      "/calculator",
    ],
    [
      "extension",
      "Chrome extension",
      "Bring the product into SellerSuit",
      "Open an Amazon or Walmart product in Chrome and import its photos, options and description.",
      "See how it works",
      "/how-it-works",
    ],
    [
      "listings",
      "Listing builder",
      "Make the listing yours",
      "Review the title, item specifics, SKU and photos before you send the draft to eBay.",
      "Check a title",
      "/tools#title",
    ],
    [
      "margins",
      "Price & profit",
      "Estimate what you keep",
      "Include shipping and selling fees in your margin calculation. Adjust your price before publishing.",
      "Check eBay fees",
      "/resources/ebay-fees-calculator",
    ],
    [
      "bulk",
      "Bulk listing",
      "Review a batch together",
      "Prepare several listings and check your remaining credits. Each new listing uses one credit.",
      "Compare plans",
      "/pricing?platform=ebay",
    ],
    [
      "orders",
      "Order tracking",
      "See what needs shipping",
      "Check order status alongside your listings and review your sales in the dashboard.",
      "See the dashboard",
      "#dashboard",
    ],
  ],
  shopify: [
    [
      "research",
      "Product explorer",
      "Explore product ideas",
      "Browse sample products by category.",
      "Preview research",
      "#dashboard",
    ],
    [
      "stores",
      "Store research",
      "Compare how stores sell",
      "Compare products and prices across sample stores.",
      "Preview store data",
      "#dashboard",
    ],
    [
      "saved",
      "Shortlist",
      "Keep ideas together",
      "Save products to revisit as you compare ideas.",
      "Request updates",
      "#interest",
    ],
  ],
  both: [
    [
      "workspaces",
      "Workspaces",
      "Switch between stores",
      "The proposed bundle would let you move between eBay and Shopify with one login.",
      "Preview workspaces",
      "#dashboard",
    ],
    [
      "research",
      "Research",
      "Keep research close to listings",
      "Review saved Shopify ideas alongside your eBay workflow in separate workspaces.",
      "Explore Shopify",
      "/shopify",
    ],
    [
      "billing",
      "Billing",
      "Review one subscription",
      "Bundle pricing is still in development. Current eBay subscriptions do not include Shopify.",
      "Check availability",
      "/pricing?platform=both",
    ],
  ],
};
export function Tour({ platform, hash }: { platform: Platform; hash: string }) {
  const items = tours[platform];
  const [selected, select] = useState(
    Math.max(
      0,
      items.findIndex(([id]) => hash === "#" + id),
    ),
  );
  const [playing, play] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (selected === items.length - 1) play(false);
      else select(selected + 1);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [playing, selected, items.length]);
  const active = items[selected];
  return (
    <section id="how" className="ss-section ss-tour">
      <h2>
        {platform === "ebay"
          ? "Explore eBay tools"
          : platform === "both"
            ? "How the bundle would work"
            : "Inside the Shopify preview"}
      </h2>
      <div className="ss-tour-body">
        <div role="group" aria-label="Explore features">
          {items.map(([id, label], index) => (
            <button
              key={id}
              aria-pressed={index === selected}
              onClick={() => {
                play(false);
                select(index);
                track("tool_explored", { platform, id });
              }}
            >
              {label}
              <ArrowRight size={17} />
            </button>
          ))}
        </div>
        <article aria-live="polite">
          <span>
            {platform === "ebay" ? "eBay tools" : "Coming soon"} / {active[1]}
          </span>
          <h3>{active[2]}</h3>
          <p>{active[3]}</p>
          {active[5].startsWith("#") ? (
            <a className="ss-text" href={active[5]}>
              {active[4]} →
            </a>
          ) : (
            <Link className="ss-text" to={active[5]}>
              {active[4]} →
            </Link>
          )}
          <div className="ss-options ss-playback">
            <button
              onClick={() => {
                if (!playing && selected === items.length - 1) select(0);
                play(!playing);
              }}
            >
              {playing
                ? "Pause tour"
                : selected === items.length - 1
                  ? "Replay tour"
                  : "Play tour"}
            </button>
            <span>
              {selected + 1} / {items.length}
            </span>
          </div>
        </article>
      </div>
    </section>
  );
}
const storefronts = [
  ["naturae", "Plants & home"],
  ["blendora", "Kitchen"],
  ["lumea", "Skincare"],
];
function StoreShowcase() {
  const [index, setIndex] = useState(0);
  const [image, category] = storefronts[index];
  return (
    <div
      className="ss-visual flow-stores"
      role="region"
      aria-label="Sample storefronts"
      aria-roledescription="carousel"
    >
      <div className="ss-orbit" />
      <div className="flow-store">
        <div className="flow-chrome">
          <i />
          <i />
          <i />
          Sample storefront
        </div>
        <img
          key={image}
          src={"/mocks/designs/store_" + image + ".png"}
          alt={category + " sample store"}
          width="600"
          height="600"
        />
        <div className="flow-heading">
          <button
            aria-label="Previous store"
            onClick={() =>
              setIndex((index + storefronts.length - 1) % storefronts.length)
            }
          >
            <ArrowLeft size={18} />
          </button>
          <strong aria-live="polite">
            {category} · {index + 1}/{storefronts.length}
          </strong>
          <button
            aria-label="Next store"
            onClick={() => setIndex((index + 1) % storefronts.length)}
          >
            <ArrowRight size={18} />
          </button>
        </div>
      </div>
      <Link className="ss-float ss-search" to="/research?view=stores">
        <Search size={19} />
        Explore sample stores
        <span>
          <ArrowRight size={20} />
        </span>
      </Link>
    </div>
  );
}
export function SellerVisual({ platform }: { platform: Platform }) {
  if (platform === "shopify") return <StoreShowcase />;
  const bundle = platform === "both";
  return (
    <div className="ss-visual">
      <div className="ss-orbit"></div>
      <img
        className="ss-person"
        width="1024"
        height="1024"
        src="/seller-workspace.webp"
        alt=""
      />
      <div className="ss-float ss-trend" aria-hidden="true">
        <small>
          <TrendingUp size={17} />
          {bundle ? "Sample orders" : "Sample sales"}
        </small>
        <strong>{bundle ? "486" : "$24,860"}</strong>
        <svg viewBox="0 0 164 46">
          <path
            d="M0 39 17 32 28 36 46 20 64 24 86 15 104 21 121 12 136 14 164 2V46H0Z"
            fill="#eee8ff"
          />
          <path
            d="M0 39 17 32 28 36 46 20 64 24 86 15 104 21 121 12 136 14 164 2"
            stroke="#7345ed"
            strokeWidth="3"
            fill="none"
          />
        </svg>
      </div>
      <div className="ss-float ss-product" aria-hidden="true">
        <img src="/camping_lantern.png" width="90" height="90" alt="" />
        <b>LED lantern</b>
        <small>$34.99</small>
      </div>
      <Link
        className="ss-float ss-search"
        to={bundle ? "/bundle#dashboard" : "/research?q=lantern"}
      >
        <Search size={19} />
        {bundle ? "Choose workspace" : "Camping lantern"}
        <span>
          <ArrowRight size={20} />
        </span>
      </Link>
      <div className="ss-float ss-state" aria-hidden="true">
        <Package size={20} />
        {bundle ? "Two workspaces" : "Listing ready"}
        <Check size={16} />
      </div>
    </div>
  );
}
