import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { track } from "@/lib/analytics";

const links = [
  ["eBay", "/ebay"],
  ["Shopify", "/shopify"],
  ["Both platforms", "/bundle"],
  ["Pricing", "/pricing"],
  ["Resources", "/documentation"],
];
export default function Navbar() {
  const { pathname: route, search, hash } = useLocation();
  const pathname = route.replace(/\/$/, "") || "/";
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setOpen(false);
    if (!hash) window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname, search, hash]);
  const upcoming = pathname === "/shopify" || pathname === "/bundle";
  const pricing = pathname === "/pricing";
  const target = upcoming
    ? "/pricing?platform=" + (pathname === "/shopify" ? "shopify" : "both")
    : pricing
      ? "/contact"
      : "/pricing";
  return (
    <header
      className="sticky top-0 z-50 border-b border-slate-200 bg-white text-[#101b32]"
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <div className="mx-auto flex h-16 max-w-[1190px] items-center justify-between gap-2 px-4 sm:h-[76px] sm:px-6">
        <Link
          to="/"
          aria-label="SellerSuit home"
          className="flex items-center gap-2 text-xl font-bold tracking-[-.055em] sm:text-2xl"
          onClick={() => setOpen(false)}
        >
          <img
            width="32"
            height="32"
            className="h-7 w-7 sm:h-8 sm:w-8"
            src="/logo.png"
            alt=""
          />
          SellerSuit
        </Link>
        <nav
          aria-label="Main"
          id="main-nav"
          className={
            (open ? "flex" : "hidden") +
            " absolute inset-x-0 top-full flex-col gap-1 border-b bg-white p-4 shadow-lg lg:static lg:flex lg:flex-row lg:gap-4 lg:border-0 lg:p-0 lg:shadow-none"
          }
        >
          {links.map(([label, path]) => (
            <Link
              key={path}
              to={path === "/pricing" && upcoming ? target : path}
              aria-current={pathname === path ? "page" : undefined}
              className="rounded-lg px-3 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 aria-[current=page]:text-blue-700"
              onClick={() => {
                setOpen(false);
                track("nav_selected", { path });
              }}
            >
              {label}
            </Link>
          ))}
          <Link
            className="px-3 py-3 text-sm font-semibold sm:hidden"
            to="/auth"
          >
            Log in
          </Link>
        </nav>
        <div className="flex items-center gap-1 sm:gap-5">
          <Link
            to="/auth"
            className="hidden text-sm font-semibold sm:block"
            onClick={() => track("nav_login")}
          >
            Log in
          </Link>
          <Link
            to={target}
            onClick={() => track("nav_action", { target })}
            className="rounded-[10px] bg-[#101b32] px-3 py-3 text-xs font-semibold text-white hover:bg-slate-700 sm:px-5 sm:text-sm"
          >
            {upcoming ? "Get updates" : pricing ? "Contact us" : "Get started"}
          </Link>
          <button
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="main-nav"
            onClick={() => setOpen(!open)}
            className="grid h-10 w-10 place-items-center lg:hidden"
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}
