import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@repo/ui/components/ui/dropdown-menu";
import { EntityFormDialog } from "@/core/entity/EntityFormDialog";
import { type FieldDef, type FormValues } from "@/core/entity/types";
import { AuditTrailList } from "@/core/ui/AuditTrailList";
import { cardClass, CardHead, Note, StatCard } from "@/core/ui/Card";
import { ConfirmDialog } from "@/core/ui/ConfirmDialog";
import { PageHeader } from "@/core/ui/PageHeader";
import { StateLayout } from "@/core/ui/StateLayout";
import { StatusBadge } from "@/core/ui/StatusBadge";
import { day, num } from "@/core/format";
import { UserFeatures } from "./UserFeatures";
import { planName, planState, STATE_LABEL } from "./status";
import { useUser, useUserActivity, useUserListings } from "./useUsers";
import { useAdjustCredits, useChangePlan, useDeleteCustomer, useDownloadData, useExtendSubscription, usePlansList, useToggleStatus, useVerifyEmail } from "./userActions";

type Action = "credits" | "plan" | "extend";

const TITLES: Record<Action, string> = { credits: "Add or remove credits", plan: "Change plan", extend: "Extend plan" };
const INITIAL: Record<Action, FormValues> = { credits: {}, plan: {}, extend: { days: 30 } };
const HINTS: Record<Action, string> = {
  credits: "Use a minus sign to take credits away.",
  plan: "Starts a 30 day period and adds the plan's credits. It does not charge the customer or change anything in Stripe.",
  extend: "Moves the end date only. It does not change anything in Stripe.",
};
const REASON: FieldDef = { name: "reason", label: "Reason (saved in the audit log)", type: "textarea", required: true, rows: 2 };

export default function UserPage() {
  const { userId = "" } = useParams();
  return <Customer key={userId} userId={userId} />;
}

function Customer({ userId }: { userId: string }) {
  const { data: user, isLoading, isError, refetch } = useUser(userId);
  const activity = useUserActivity(userId);
  const listings = useUserListings(userId);
  const { data: plans } = usePlansList();
  const [action, setAction] = useState<Action | null>(null);
  const [confirm, setConfirm] = useState<"status" | "email" | "delete" | null>(null);

  const adjustCredits = useAdjustCredits(userId);
  const changePlan = useChangePlan(userId);
  const extend = useExtendSubscription(userId);
  const toggleStatus = useToggleStatus(userId);
  const verifyEmail = useVerifyEmail(userId);
  const navigate = useNavigate();
  const [progress, setProgress] = useState("");
  const download = useDownloadData(userId);
  const deleteCustomer = useDeleteCustomer(userId, () => navigate("/users", { replace: true }));
  const startDownload = () => {
    setProgress("Preparing the download…");
    download.mutate((done, total) => setProgress(`Downloading ${done} of ${total}…`), { onSettled: () => setProgress("") });
  };

  const fields = useMemo<Record<Action, FieldDef[]>>(
    () => ({
      credits: [{ name: "amount", label: "Credits", type: "number", required: true }, REASON],
      plan: [
        { name: "planId", label: "Plan", type: "select", required: true, options: (plans ?? []).map((p) => ({ value: p.id, label: `eBay ${p.display_name}` })) },
        REASON,
      ],
      extend: [{ name: "days", label: "Days", type: "number", required: true }, REASON],
    }),
    [plans],
  );

  const submit = async (v: FormValues) => {
    const reason = String(v.reason ?? "").trim();
    if (action === "plan" && !v.planId) return void toast.error("Choose a plan first");
    try {
      if (action === "credits") await adjustCredits.mutateAsync({ amount: Math.trunc(Number(v.amount)) || 0, reason });
      if (action === "plan") await changePlan.mutateAsync({ planId: String(v.planId), reason });
      if (action === "extend") await extend.mutateAsync({ days: Math.trunc(Number(v.days)) || 0, reason });
      setAction(null);
    } catch {
      // The mutation already showed why; keep the form open.
    }
  };

  const back = (
    <Link to="/users" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-foreground">
      <ArrowLeft className="h-4 w-4" />Customers
    </Link>
  );

  if (!user) {
    return (
      <div className="space-y-4">
        {back}
        <section className={cardClass}>
          <StateLayout isLoading={isLoading} isError={isError} isEmpty onRetry={() => refetch()} emptyTitle="This account does not exist">{null}</StateLayout>
        </section>
      </div>
    );
  }

  const name = user.full_name || user.email || "No name";
  const active = user.is_active !== false;
  const state = planState(user.plan);
  const { text, tone } = STATE_LABEL[state];
  const isTrial = state === "trial" || state === "ended";
  const end = isTrial ? user.plan?.trial_end : user.plan?.current_period_end;
  const endLabel = end ? `${new Date(end) > new Date() ? (state === "paid" ? "Renews" : "Ends") : "Ended"} ${day(end)}` : "No end date";
  const live = (value: string) => (activity.isLoading ? <span className="text-muted-foreground">…</span> : activity.data ? value : "–");

  return (
    <div className="space-y-4">
      {back}
      <PageHeader
        title={name}
        description={`${user.full_name ? `${user.email} · ` : ""}Joined ${day(user.created_at)}${active ? "" : " · Suspended"}`}
        actions={
          <>
            {progress && <span role="status" className="text-[13px] tabular-nums text-muted-foreground">{progress}</span>}
            <Button variant="outline" size="sm" className="h-9 text-[13px]" onClick={() => setAction("credits")}>Credits</Button>
            <Button variant="outline" size="sm" className="h-9 text-[13px]" onClick={() => setAction("plan")}>Change plan</Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" className="h-9 w-9" aria-label="More actions"><MoreHorizontal className="h-4 w-4" /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {user.plan && <DropdownMenuItem onClick={() => setAction("extend")}>Extend plan</DropdownMenuItem>}
                <DropdownMenuItem onClick={() => setConfirm("email")}>Verify email</DropdownMenuItem>
                <DropdownMenuItem className={active ? "text-red-700 dark:text-red-400" : ""} onClick={() => setConfirm("status")}>
                  {active ? "Suspend account" : "Turn account back on"}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem disabled={download.isPending} onClick={startDownload}>Download data</DropdownMenuItem>
                {user.email && <DropdownMenuItem className="text-red-700 dark:text-red-400" onClick={() => setConfirm("delete")}>Delete account</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      <StatCard
        label="Key numbers"
        stats={[
          { label: "Orders", value: live(num(activity.data?.total_orders)) },
          { label: "Active listings", value: listings.data !== undefined ? num(listings.data) : listings.isError ? "–" : "…" },
          { label: "Credits", value: num(user.credits) },
          { label: "Last eBay sync", value: live(activity.data?.latest_synced_at ? day(activity.data.latest_synced_at) : "Never") },
        ]}
      />

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <section className={cardClass}>
            <CardHead title="Plan" />
            <div className="flex min-h-[52px] items-center justify-between gap-4 border-t border-border px-4 py-2">
              <div className="min-w-0">
                <p className="font-medium">{user.plan ? planName(user.plan) : "No plan"}</p>
                {user.plan && <p className="text-xs text-muted-foreground">{endLabel}</p>}
              </div>
              {user.plan && <StatusBadge value={text} tone={tone} />}
            </div>
          </section>
          <section className={cardClass}>
            <CardHead title="Payments and refunds" />
            <div className="border-t border-border"><Note title="No payments yet">They show here once Stripe is connected.</Note></div>
          </section>
        </div>
        <div className="space-y-4">
          <UserFeatures userId={userId} />
          <section className={cardClass}>
            <CardHead title="Admin activity" />
            <AuditTrailList userId={userId} />
          </section>
        </div>
      </div>

      {action && (
        <EntityFormDialog
          open
          onOpenChange={(o) => !o && setAction(null)}
          title={TITLES[action]}
          description={HINTS[action]}
          fields={fields[action]}
          initialValues={INITIAL[action]}
          submitting={adjustCredits.isPending || changePlan.isPending || extend.isPending}
          onSubmit={submit}
        />
      )}
      <ConfirmDialog
        open={confirm === "status"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={active ? `Suspend ${name}?` : `Turn ${name} back on?`}
        description={active ? "The extension stops working for this customer. Their plan is not cancelled." : "The extension works for this customer again."}
        destructive={active}
        reasonRequired
        confirmLabel={active ? "Suspend" : "Turn on"}
        onConfirm={async (reason) => { await toggleStatus.mutateAsync({ isActive: !active, reason }); }}
      />
      <ConfirmDialog
        open={confirm === "email"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Verify this email?"
        description={`Marks ${user.email} as verified without the customer clicking the link.`}
        confirmLabel="Verify"
        onConfirm={async () => { await verifyEmail.mutateAsync(); }}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Delete ${name} for good?`}
        description="Removes the login, orders, listings and settings. This cannot be undone. Only the admin log and paid checkouts stay. Download the data first if the customer asked for it."
        destructive
        reasonRequired
        typeToConfirm={user.email ?? undefined}
        confirmLabel="Delete account"
        onConfirm={async (reason) => { await deleteCustomer.mutateAsync({ email: user.email ?? "", reason }); }}
      />
    </div>
  );
}
