import { useState, useRef } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Pause,
  Play,
  Calculator,
  Search,
  CalendarDays,
  Store,
  ChartColumn,
  Tags,
  BookOpen,
  CheckCircle2,
  Bookmark,
  Package,
  MousePointer2,
} from "lucide-react";
import type { Platform } from "@/config/platforms";
import { sample, usd } from "@/config/demoCatalog";

const brands = [
  ["amazon-icon", "Amazon", "Product import"],
  ["walmart-spark", "Walmart", "Product import"],
  ["ebay", "eBay", "Listings & orders"],
  ["shopify", "Shopify", "Research preview"],
];
export function LogoStrip({ ebayOnly = false }: { ebayOnly?: boolean }) {
  const shown = ebayOnly
    ? brands.filter(
        ([, name]) =>
          name === "eBay" || name === "Amazon" || name === "Walmart",
      )
    : brands;
  const [paused, setPaused] = useState(false);
  return (
    <section className="flow-logos" aria-label="Platforms and product sources">
      <div className="flow-mask">
        <div className="flow-track" data-paused={paused}>
          {[0, 1, 2].map((i) => (
            <ul key={i} aria-hidden={i > 0}>
              {shown.map(([logo, name, role]) => (
                <li key={name}>
                  <img
                    alt=""
                    src={"/logos/" + logo + ".svg"}
                    width="36"
                    height="36"
                  />
                  <div>
                    {name}
                    <small>{role}</small>
                  </div>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
      <button
        aria-label={paused ? "Play logos" : "Pause logos"}
        onClick={() => setPaused(!paused)}
      >
        {paused ? <Play size={16} /> : <Pause size={16} />}
      </button>
    </section>
  );
}
const paths = {
  ebay: [
    [
      "Import a product",
      "Bring in photos, price and options from Amazon or Walmart.",
      "See the import steps",
      "/how-it-works",
    ],
    [
      "Check your profit",
      "Set a price that covers shipping and fees.",
      "Calculate profit",
      "/calculator",
    ],
    [
      "List on eBay",
      "Review the draft, publish and track orders.",
      "Try the dashboard",
      "#dashboard",
    ],
  ],
  shopify: [
    [
      "Find an idea",
      "Browse sample products by category.",
      "Explore products",
      "/research",
    ],
    [
      "Compare stores",
      "See what similar stores sell and at what price.",
      "Compare stores",
      "/research?view=stores",
    ],
    [
      "Build a shortlist",
      "Save promising products for a closer look.",
      "Try saving a product",
      "/research?view=products",
    ],
  ],
  both: [
    [
      "Research a product",
      "Explore the sample catalog for your Shopify store.",
      "Explore products",
      "/research",
    ],
    [
      "Check your costs",
      "Compare the landed cost with your eBay price.",
      "Calculate profit",
      "/calculator",
    ],
    [
      "Switch workspaces",
      "Preview listings and store research side by side.",
      "Preview the bundle",
      "#dashboard",
    ],
  ],
};
const product = sample[0];
function Scene({ platform, step }: { platform: Platform; step: number }) {
  const shop = platform === "shopify";
  const Icon =
    step === 0
      ? MousePointer2
      : step === 1
        ? Calculator
        : shop
          ? Bookmark
          : CheckCircle2;
  const fee = 4.75;
  const rows =
    step === 0
      ? platform === "ebay"
        ? [
            ["Product cost", usd.format(product.cost)],
            ["Shipping", usd.format(product.shipping)],
          ]
        : [
            ["Category", product.category],
            ["Units sold", product.sold],
          ]
      : step === 1
        ? shop
          ? [
              ["Store", product.seller],
              ["Sale price", usd.format(product.price)],
            ]
          : [
              ["Cost + shipping", usd.format(product.cost + product.shipping)],
              ["Example fees", usd.format(fee)],
            ]
        : shop
          ? [
              ["Saved to", "Shortlist"],
              ["Category", product.category],
            ]
          : platform === "both"
            ? [
                ["eBay", "Listings"],
                ["Shopify", "Research"],
              ]
            : [
                ["Listing", "Active"],
                ["Orders", "1 to ship"],
              ];
  return (
    <div className="flow-stage">
      <div className="flow-window" key={step}>
        <div className="flow-chrome">
          <i />
          <i />
          <i />
          SellerSuit · Sample data
        </div>
        <div className="flow-item">
          <img src="/camping_lantern.png" alt="" width="82" height="82" />
          <div>
            <small>{product.category}</small>
            <strong>{product.title}</strong>
            {usd.format(product.price)}
          </div>
        </div>
        {rows.map(([label, value]) => (
          <div className="flow-row" key={label}>
            {label}
            <b>{value}</b>
          </div>
        ))}
        <div className="flow-result">
          <Icon size={20} />
          {step === 0
            ? platform === "ebay"
              ? "Draft imported"
              : "Product found"
            : step === 1
              ? shop
                ? product.sold + " units sold"
                : "Estimated profit " +
                  usd.format(
                    product.price - product.shipping - product.cost - fee,
                  )
              : shop
                ? "Idea saved"
                : platform === "both"
                  ? "Two workspaces"
                  : "Listed on eBay"}
        </div>
      </div>
    </div>
  );
}
export function Workflow({ platform }: { platform: Platform }) {
  const [step, select] = useState(0);
  const items = paths[platform];
  return (
    <section id="workflow" className="ss-section flow-section">
      <p className="ss-eyebrow">
        {platform === "ebay" ? "How it works" : "Preview · Coming soon"}
      </p>
      <h2>
        {platform === "ebay"
          ? "Your first listing in 3 steps"
          : platform === "shopify"
            ? "From idea to shortlist"
            : "One product, two platforms"}
      </h2>
      <div className="flow-layout">
        <div className="flow-steps">
          {items.map(([title, body], i) => (
            <button
              key={title}
              aria-pressed={step === i}
              onClick={() => select(i)}
            >
              <span>{i + 1}</span>
              <div>
                <strong>{title}</strong>
                <small>{body}</small>
              </div>
            </button>
          ))}
        </div>
        <div aria-live="polite">
          <Scene step={step} platform={platform} />
          <div className="flow-actions">
            <Link to={items[step][3]}>{items[step][2]} ↗</Link>
            <button onClick={() => select((step + 1) % 3)}>
              {step === 2 ? "Restart" : "Next step"} <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

const tools = [
  [
    "Profit calculator",
    "Estimate your take-home profit.",
    "/calculator",
    Calculator,
  ],
  [
    "Title & keywords",
    "Check an eBay title before listing.",
    "/tools#title",
    Tags,
  ],
  ["Batch margins", "Check several products at once.", "/tools#batch", Package],
  ["Product explorer", "Compare prices in the demo.", "/research", Search],
  ["Store insights", "Explore a sample store.", "/research?view=stores", Store],
  ["Ad returns", "Check revenue per ad dollar.", "/tools#roas", ChartColumn],
  ["Sales calendar", "Plan a launch date.", "/tools#calendar", CalendarDays],
  ["Seller guides", "Learn sourcing and listing basics.", "/blog", BookOpen],
] as const;
export function ToolRail({ shop }: { shop: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const cards = shop ? [...tools.slice(3), ...tools.slice(0, 3)] : tools;
  function move(dir: number) {
    const rail = ref.current;
    if (!rail) return;
    const max = rail.scrollWidth - rail.clientWidth;
    const left =
      dir < 0 && rail.scrollLeft < 2
        ? max
        : dir > 0 && rail.scrollLeft >= max - 2
          ? 0
          : rail.scrollLeft +
            dir *
              (rail.children[1].getBoundingClientRect().left -
                rail.children[0].getBoundingClientRect().left);
    rail.scrollTo({ left });
  }
  return (
    <section className="ss-section flow-tools" aria-label="Seller resources">
      <div className="flow-heading">
        <h2>Free tools and guides</h2>
        <button aria-label="Previous tools" onClick={() => move(-1)}>
          <ArrowLeft />
        </button>
        <button aria-label="Next tools" onClick={() => move(1)}>
          <ArrowRight />
        </button>
      </div>
      <div className="flow-rail" ref={ref}>
        {cards.map(([title, description, to, Icon]) => (
          <Link to={to} key={title}>
            <Icon />
            <strong>{title}</strong>
            {description}
            <ArrowRight />
          </Link>
        ))}
      </div>
    </section>
  );
}
