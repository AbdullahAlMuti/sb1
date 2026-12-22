import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  Menu,
  X,
  UserRound,
  ArrowUpRight,
  Sparkles,
} from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { track } from "@/lib/analytics";
import "./navigation.css";

const menus = {
  Products: [
    [
      "eBay seller tools",
      ["Explore eBay", "/ebay"],
      ["Product research demo", "/research"],
      ["Competitor comparison", "/research?view=sellers"],
      ["Batch profit scanner", "/tools#batch"],
      ["Listing builder", "/ebay#listings"],
      ["Product sourcing", "/ebay#sourcing"],
      ["Price & profit", "/ebay#margins"],
      ["Order tracking", "/ebay#orders"],
      ["Chrome extension", "/ebay#extension"],
    ],
    [
      "Shopify preview",
      ["Explore Shopify", "/shopify"],
      ["Ad examples", "/research?view=ads"],
      ["Store comparison demo", "/research?view=stores"],
      ["Product explorer", "/shopify#research"],
      ["Store research", "/shopify#stores"],
      ["Product shortlist", "/shopify#saved"],
    ],
    [
      "Both platforms",
      ["Bundle preview", "/bundle"],
      ["Data sources", "/#reports"],
      ["Switch workspaces", "/bundle#workspaces"],
      ["Compare availability", "/pricing?platform=both"],
    ],
  ],
  Solutions: [
    [
      "Start selling",
      ["Choose a seller path", "/#seller-guide"],
      ["From Amazon to eBay", "/ebay#sourcing"],
      ["From Walmart to eBay", "/ebay#extension"],
      ["Create your first listing", "/how-it-works"],
    ],
    [
      "Manage a store",
      ["Compare suppliers", "/research?view=sourcing"],
      ["Bulk listing", "/ebay#bulk"],
      ["Sales dashboard", "/ebay#dashboard"],
      ["Estimate your margins", "/calculator"],
    ],
    [
      "Plan your next store",
      ["Shopify launch preview", "/shopify"],
      ["Sell on both platforms", "/bundle"],
      ["Market reports", "/#reports"],
      ["Automation services", "/automation-services"],
    ],
  ],
  Resources: [
    [
      "Learn",
      ["SellerSuit Academy", "/#academy"],
      ["Seller guides", "/blog"],
      ["Product walkthrough", "/how-it-works"],
      ["Documentation", "/documentation"],
      ["FAQs", "/faq"],
    ],
    [
      "Free tools",
      ["ROAS calculator","/tools#roas"],
      ["Listing calendar", "/tools#calendar"],
      ["Market insights demo", "/research?view=market"],
      ["Title checker", "/tools#title"],
      ["Keyword organizer", "/tools#keywords"],
      ["eBay fee calculator", "/resources/ebay-fees-calculator"],
      ["Profit calculator", "/calculator"],
    ],
    [
      "SellerSuit",
      ["About us", "/about"],
      ["Meet the team", "/team"],
      ["Services", "/services"],
      ["Contact support", "/contact"],
    ],
  ],
} satisfies Record<string, [string, ...[string, string][]][]>;
type Group = keyof typeof menus;
export default function Navbar() {
  const { pathname, search, hash } = useLocation();
  const route = pathname.replace(/\/$/, "");
  const pricing = route === "/pricing";
  const mode = pricing
    ? new URLSearchParams(search).get("platform")
    : route === "/shopify"
      ? "shopify"
      : route === "/bundle"
        ? "both"
        : "ebay";
  const preview = mode === "shopify" || mode === "both";
  const plans = preview ? "/pricing?platform=" + mode : "/pricing";
  const [mobile, setMobile] = useState(false);
  const [group, setGroup] = useState<Group | null>(null);
  const head = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  function close() {
    setMobile(false);
    setGroup(null);
  }
  useEffect(() => {
    close();
    if (hash && route === "/tools")
      document.getElementById(hash.slice(1))?.scrollIntoView();
    if (!hash) window.scrollTo({ top: 0, behavior: "instant" });
  }, [route, search, hash]);
  useEffect(() => {
    function outside(e: Event) {
      if (!head.current?.contains(e.target as Node)) close();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, []);
  const banner = preview
    ? "Preview access · No payment required"
    : "Try SellerSuit for eBay · 7 days for $1";
  return (
    <>
      <div className="ss-promo">
        <span>{banner}</span>
        <Link
          to={
            preview ? (mode === "shopify" ? "/shopify" : "/bundle") : "/pricing"
          }
        >
          {preview ? "Explore" : "See plans"} <ArrowRight size={15} />
        </Link>
      </div>
      <header
        className="ss-nav"
        ref={head}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            if (group) {
              head.current
                ?.querySelector<HTMLButtonElement>("#open-" + group)
                ?.focus();
              setGroup(null);
            } else {
              close();
              toggle.current?.focus();
            }
          }
        }}
      >
        <div className="ss-nav-inner">
          <Link to="/" className="ss-wordmark" onClick={close}>
            <img width="34" height="34" src="/logo.png" alt="" />
            SellerSuit
          </Link>
          <nav
            id="main-nav"
            className={mobile ? "expanded" : ""}
            aria-label="Main"
            onClick={(e) => {
              if ((e.target as Element).closest("a")) close();
            }}
          >
            {(Object.keys(menus) as Group[]).map((label) => (
              <div key={label}>
                <button
                  id={"open-" + label}
                  aria-expanded={label === group}
                  aria-controls={"menu-" + label}
                  onClick={() => {
                    setGroup(label === group ? null : label);
                    track("menu_selected", { label });
                  }}
                >
                  {label}
                  <ChevronDown size={15} />
                </button>
                <div
                  className="ss-mega"
                  hidden={group !== label}
                  id={"menu-" + label}
                >
                  {menus[label].map(([title, ...items]) => (
                    <section key={title}>
                      <h2>{title}</h2>
                      {items.map(([name, to]) => (
                        <Link
                          key={to}
                          to={to}
                          onClick={() => track("nav_selected", { path: to })}
                        >
                          {name}
                          <ArrowUpRight size={14} />
                        </Link>
                      ))}
                    </section>
                  ))}
                </div>
              </div>
            ))}
            <Link className="ss-free" to="/tools">
              <Sparkles size={16} />
              Free tools
            </Link>
            <Link to={plans}>Pricing</Link>
            <Link to="/auth" className="ss-mobile-auth">
              Sign in
            </Link>
          </nav>
          <Link
            to="/auth"
            className="ss-auth"
            onClick={() => track("nav_login")}
          >
            <UserRound size={17} />
            Sign in
          </Link>
          <Link
            className="ss-nav-cta"
            onClick={close}
            to={preview ? (pricing ? "/contact" : plans) : "/signup?plan=trial"}
          >
            {preview
              ? pricing
                ? "Contact us"
                : "Get updates"
              : "Start $1 trial"}
            <ArrowRight size={18} />
          </Link>
          <button
            className="ss-burger"
            ref={toggle}
            aria-expanded={mobile}
            aria-label={mobile ? "Close menu" : "Open menu"}
            aria-controls="main-nav"
            onClick={() => {
              setGroup(null);
              setMobile(!mobile);
            }}
          >
            {mobile ? <X /> : <Menu />}
          </button>
        </div>
      </header>
    </>
  );
}
