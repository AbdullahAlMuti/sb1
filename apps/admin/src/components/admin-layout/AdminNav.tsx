import { Fragment } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronsUpDown } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";
import { cn } from "@repo/ui/lib/utils";
import { useTheme } from "@repo/ui/theme/useTheme";
import { navItems } from "@/app/routes";
import { useAdminIdentity } from "@/core/auth/useAdminIdentity";
import { AdminSearch } from "@/core/search/SearchDialog";

function AccountMenu() {
  const identity = useAdminIdentity();
  const { theme, toggleTheme } = useTheme();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account"
        className="flex h-10 shrink-0 items-center gap-2 rounded-lg px-2.5 text-left hover:bg-muted md:w-full"
      >
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-foreground text-xs font-medium text-background">
          {identity.initial}
        </span>
        <span className="hidden min-w-0 flex-1 truncate font-medium md:block">{identity.name}</span>
        <ChevronsUpDown className="hidden h-3.5 w-3.5 text-muted-foreground md:block" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel className="truncate text-xs font-normal text-muted-foreground">{identity.email}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={toggleTheme}>{theme === "dark" ? "Light mode" : "Dark mode"}</DropdownMenuItem>
        <DropdownMenuItem onClick={() => identity.signOut()}>Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Side menu from 768px up, one scrolling row above the page on phones. */
export function AdminNav() {
  const { pathname } = useLocation();
  const queryClient = useQueryClient();
  // The longest match: /ebay/menu is "Pages", not also "Orders" at /ebay.
  const current = pathname === "/" ? "overview" : navItems.map((n) => n.path).filter((p) => `${pathname}/`.startsWith(`/${p}/`)).sort((x, y) => y.length - x.length)[0];

  return (
    <header className="sticky top-0 z-30 flex items-center gap-1 border-b border-border bg-background px-2 md:fixed md:inset-y-0 md:left-0 md:w-52 md:flex-col md:items-stretch md:border-b-0 md:border-r md:px-2.5 md:py-3">
      <Link to="/overview" className="hidden h-10 items-center gap-2 px-2.5 text-[15px] font-semibold md:mb-1 md:flex">
        <img src="/logo.png" alt="" className="h-6 w-6 object-contain" />
        SellerSuit
      </Link>
      <AdminSearch />
      <nav aria-label="Main" className="flex min-w-0 flex-1 gap-0.5 overflow-x-auto py-1.5 [scrollbar-width:none] md:flex-col md:py-0">
        {navItems.map(({ path, label, group, preload }, i) => {
          const active = path === current;
          const warm = () => preload(queryClient);
          return (
            <Fragment key={path}>
              {group && group !== navItems[i - 1]?.group && (
                <span className="flex h-10 shrink-0 items-center border-l border-border pl-3 pr-1 text-xs text-muted-foreground md:mt-4 md:h-7 md:border-l-0 md:px-2.5">{group}</span>
              )}
              {!group && navItems[i - 1]?.group && <span aria-hidden className="mx-2 h-5 shrink-0 self-center border-l border-border md:mx-0 md:h-4 md:border-l-0" />}
              <Link
                aria-label={group ? `${group} ${label.toLowerCase()}` : undefined}
                to={`/${path}`}
                aria-current={active ? "page" : undefined}
                onPointerEnter={warm}
                onFocus={warm}
                className={cn(
                  "flex h-10 shrink-0 items-center whitespace-nowrap rounded-lg px-2.5 font-medium md:h-9",
                  active ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </Link>
            </Fragment>
          );
        })}
      </nav>
      <AccountMenu />
    </header>
  );
}
