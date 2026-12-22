import { Layers } from "lucide-react";
import { Link } from "react-router-dom";
import { track } from "@/lib/analytics";

import { platforms, type Platform } from "@/config/platforms";

export function PlatformSelector({
  active,
  pricing = false,
}: {
  active: Platform | null;
  pricing?: boolean;
}) {
  return (
    <nav className="ss-switch" aria-label="Selling platform">
      {Object.entries(platforms).map(([key, { name, path, logo }]) => (
        <Link
          key={key}
          to={pricing ? "/pricing?platform=" + key : path}
          aria-current={active === key ? "page" : undefined}
          onClick={() =>
            track("platform_selected", {
              platform: key,
              source: pricing ? "pricing" : "hero",
            })
          }
        >
          {logo ? (
            <img src={logo} alt="" width="19" height="21" />
          ) : (
            <Layers size={19} aria-hidden />
          )}
          {name}
        </Link>
      ))}
    </nav>
  );
}

export function Interest({ platform }: { platform: "shopify" | "both" }) {
  const name = platform === "both" ? "eBay + Shopify" : "Shopify";
  const email = "contact@sellersuit.com";
  const subject = encodeURIComponent("SellerSuit interest — " + name);
  const body = encodeURIComponent(
    "Hi SellerSuit, please email me when " + name + " is available. Thanks!",
  );
  return (
    <div className="ss-interest">
      <a
        className="ss-button ss-primary"
        href={`mailto:${email}?subject=${subject}&body=${body}`}
        onClick={() => track("interest_email_opened", { platform })}
      >
        Email me at launch
      </a>
      <p>Send the draft to {email} to request updates. No payment required.</p>
    </div>
  );
}
