import { useMemo } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { EBAY_PAGES, ebayMenu, HOME_PAGE, type MenuEntry } from "@repo/config/ebayMenu";
import { Button } from "@repo/ui/components/ui/button";
import { Input } from "@repo/ui/components/ui/input";
import { Switch } from "@repo/ui/components/ui/switch";
import { cn } from "@repo/ui/lib/utils";
import { cardClass } from "@/core/ui/Card";
import { PageHeader } from "@/core/ui/PageHeader";
import { StateLayout } from "@/core/ui/StateLayout";
import { configRef, useAppConfig, useSaveAppConfig } from "@/core/settings/appConfig";
import { EarlierVersions } from "@/core/settings/EarlierVersions";
import { SaveBar } from "@/core/settings/SaveBar";
import { useDraft } from "@/core/settings/useDraft";
import { useUserCounts } from "@/modules/users/useUsers";
import { menuProblem, moved } from "./controls";

const originalName = (key: string) => EBAY_PAGES.find((p) => p.key === key)?.label;

/** Names, order and hidden pages of the eBay customer's side menu. */
export default function MenuPage() {
  const { data, isLoading, isError, refetch } = useAppConfig<MenuEntry[]>("ebay_menu");
  const saved = useMemo(() => ebayMenu(data?.value), [data]);
  const draft = useDraft(saved, data?.version ?? "");
  const save = useSaveAppConfig<MenuEntry[]>("ebay_menu", "Saved. Customers see it the next time they open the site.", draft.discard);
  const accounts = useUserCounts().data?.all;
  const menu = draft.value;
  const change = (key: string, patch: Partial<MenuEntry>) => draft.set(menu.map((m) => (m.key === key ? { ...m, ...patch } : m)));

  return (
    <div className="space-y-4">
      <PageHeader title="eBay pages" description="The side menu of eBay customers. A hidden page leaves the menu; to close it for good, pause its feature." actions={data && <EarlierVersions<MenuEntry[]> of={configRef("ebay_menu")} onPick={(v) => draft.set(ebayMenu(v))} />} />
      <section className={cardClass}>
        <StateLayout isLoading={isLoading} isError={isError} onRetry={() => refetch()}>
          <ol>
            {menu.map((m, i) => (
              <li key={m.key} className="flex items-center gap-3 border-t border-border px-4 py-2 first:border-t-0">
                <Input aria-label={`Name of ${originalName(m.key)}`} value={m.label} maxLength={30} onChange={(e) => change(m.key, { label: e.target.value })} className={cn("h-9 min-w-0 flex-1 text-[13px] sm:max-w-xs", m.hidden && "text-muted-foreground")} />
                <span className="hidden flex-1 truncate text-xs text-muted-foreground sm:block">{m.label.trim() !== originalName(m.key) && `Was “${originalName(m.key)}”`}</span>
                <Switch checked={!m.hidden} disabled={m.key === HOME_PAGE} aria-label={`Show ${m.label}`} onCheckedChange={(on) => change(m.key, { hidden: !on })} />
                <span className="flex">
                  <Button variant="ghost" size="icon" className="h-9 w-9 text-muted-foreground" aria-label={`Move ${m.label} up`} disabled={i === 0} onClick={() => draft.set(moved(menu, i, -1))}><ArrowUp className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" className="h-9 w-9 text-muted-foreground" aria-label={`Move ${m.label} down`} disabled={i === menu.length - 1} onClick={() => draft.set(moved(menu, i, 1))}><ArrowDown className="h-4 w-4" /></Button>
                </span>
              </li>
            ))}
          </ol>
        </StateLayout>
      </section>
      <SaveBar
        dirty={draft.dirty}
        saving={save.isPending}
        problem={menuProblem(menu)}
        note={accounts != null && `Changes the menu of all ${accounts.toLocaleString("en-US")} accounts`}
        onDiscard={draft.discard}
        onSave={() => save.mutate({ value: menu.map((m) => ({ ...m, label: m.label.trim() })), base: draft.base })}
      />
    </div>
  );
}
