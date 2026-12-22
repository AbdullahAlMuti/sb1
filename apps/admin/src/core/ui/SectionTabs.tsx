import { createContext, useContext, type ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { tabClass, tabRowClass } from "./Card";

export interface SectionTab {
  to: string;
  label: string;
}

const Ctx = createContext<SectionTab[] | null>(null);

/** Pages that share one menu item. PageHeader draws these links under its title. */
export function SectionTabs({ tabs, children }: { tabs: SectionTab[]; children: ReactNode }) {
  return <Ctx.Provider value={tabs}>{children}</Ctx.Provider>;
}

export function SectionTabRow() {
  const tabs = useContext(Ctx);
  if (!tabs) return null;
  return (
    <nav aria-label="Section" className={`${tabRowClass} w-full border-b border-border`}>
      {tabs.map((t) => (
        <NavLink key={t.to} to={t.to} end className={({ isActive }) => tabClass(isActive)}>{t.label}</NavLink>
      ))}
    </nav>
  );
}
