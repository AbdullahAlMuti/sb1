import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { MoreHorizontal, RefreshCw } from 'lucide-react';
import { supabase } from '@repo/api-client/supabase/client';
import { Button } from '@repo/ui/components/ui/button';
import { Input } from '@repo/ui/components/ui/input';
import { Label } from '@repo/ui/components/ui/label';
import { Textarea } from '@repo/ui/components/ui/textarea';
import { Switch } from '@repo/ui/components/ui/switch';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@repo/ui/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@repo/ui/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@repo/ui/components/ui/alert-dialog';
import { toast } from 'sonner';
import { useRealtimePlans } from '@repo/api-client/hooks/useRealtimeSync';
import { useAuth } from '@repo/auth/hooks/useAuth';
import { cardClass } from '@/core/ui/Card';
import { DataTable, type Column } from '@/core/ui/DataTable';
import { PageHeader } from '@/core/ui/PageHeader';
import { StatusBadge } from '@/core/ui/StatusBadge';
import { mutateAdminPlanConfig } from '../lib/adminPlanConfig';

/* Theme tokens, so inline styles follow light and dark. */
const sb = {
  primary: "hsl(var(--primary))",
  primaryDeep: "hsl(var(--foreground))",
  ink: "hsl(var(--foreground))",
  inkMute: "hsl(var(--muted-foreground))",
  inkFaint: "hsl(var(--muted-foreground))",
  canvas: "hsl(var(--card))",
  canvasSoft: "hsl(var(--muted))",
  canvasNight: "hsl(var(--muted))",
  hairline: "hsl(var(--border))",
  hairlineCool: "hsl(var(--border))",
  onPrimary: "hsl(var(--primary-foreground))",
  onDark: "hsl(var(--foreground))",
} as const;

interface Plan {
  id: string;
  name: string;
  display_name: string;
  price_monthly: number;
  price_yearly: number;
  credits_per_month: number;
  max_listings: number;
  max_auto_orders: number;
  features: string[] | null;
  is_active: boolean;
  stripe_price_id_monthly: string | null;
  stripe_price_id_yearly: string | null;
  stripe_price_id_one_time: string | null;
  sort_order: number;
  is_trial: boolean;
  is_popular: boolean;
  trial_duration_days: number;
  order_reset_frequency: string;
  slug: string | null;
  short_description: string | null;
  long_description: string | null;
  best_for: string | null;
  badge_text: string | null;
  cta_text: string | null;
  is_public: boolean;
  trial_requires_card: boolean;
  stripe_product_id: string | null;
  archived_at: string | null;
  /** Accounts on this plan, paid or not. */
  accounts: number;
}

interface PlanFormData {
  name: string;
  display_name: string;
  price_monthly: number;
  price_yearly: number;
  features: string;
  is_active: boolean;
  stripe_price_id_monthly: string;
  stripe_price_id_yearly: string;
  stripe_price_id_one_time: string;
  sort_order: number;
  is_trial: boolean;
  is_popular: boolean;
  trial_duration_days: number;
  order_reset_frequency: string;
  slug: string;
  short_description: string;
  long_description: string;
  best_for: string;
  badge_text: string;
  cta_text: string;
  is_public: boolean;
  trial_requires_card: boolean;
  stripe_product_id: string;
}

export default function AdminPlans() {
  const { user } = useAuth();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [failed, setFailed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [deletingPlan, setDeletingPlan] = useState<Plan | null>(null);
  const [archivingPlan, setArchivingPlan] = useState<Plan | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const fetchPlansCallback = useCallback(() => {
    fetchPlans();
  }, []);

  useRealtimePlans(fetchPlansCallback);

  useEffect(() => {
    fetchPlans();
  }, [user]);

  const fetchPlans = async () => {
    try {
      const { data, error } = await supabase
        .from('plans')
        .select('*, user_plans(count)')
        .order('price_monthly', { ascending: true });

      if (error) throw error;

      const mappedPlans: Plan[] = (data || []).map(p => ({
        id: p.id,
        name: p.name,
        display_name: p.display_name,
        price_monthly: p.price_monthly ?? 0,
        price_yearly: p.price_yearly ?? 0,
        credits_per_month: p.credits_per_month ?? 0,
        max_listings: p.max_listings ?? 10,
        max_auto_orders: p.max_auto_orders ?? 0,
        features: Array.isArray(p.features) ? p.features as string[] : null,
        is_active: p.is_active ?? true,
        stripe_price_id_monthly: p.stripe_price_id_monthly,
        stripe_price_id_yearly: p.stripe_price_id_yearly,
        stripe_price_id_one_time: (p as any).stripe_price_id_one_time ?? null,
        sort_order: (p as any).sort_order ?? 0,
        is_trial: (p as any).is_trial ?? false,
        is_popular: (p as any).is_popular ?? false,
        trial_duration_days: (p as any).trial_duration_days ?? 14,
        order_reset_frequency: (p as any).order_reset_frequency ?? 'monthly',
        slug: (p as any).slug ?? null,
        short_description: (p as any).short_description ?? null,
        long_description: (p as any).long_description ?? null,
        best_for: (p as any).best_for ?? null,
        badge_text: (p as any).badge_text ?? null,
        cta_text: (p as any).cta_text ?? null,
        is_public: (p as any).is_public ?? true,
        trial_requires_card: (p as any).trial_requires_card ?? false,
        stripe_product_id: (p as any).stripe_product_id ?? null,
        archived_at: (p as any).archived_at ?? null,
        accounts: (p as any).user_plans?.[0]?.count ?? 0,
      }));

      setPlans(mappedPlans);
      setFailed(false);
    } catch (error) {
      console.error('Error fetching plans:', error);
      setFailed(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSavePlan = async (formData: PlanFormData) => {
    setIsSaving(true);
    try {
      const featuresArray = formData.features
        .split('\n')
        .map(f => f.trim())
        .filter(f => f.length > 0);

      const planData = {
        name: formData.name,
        display_name: formData.display_name,
        price_monthly: formData.price_monthly,
        price_yearly: formData.price_yearly,
        features: featuresArray,
        is_active: formData.is_active,
        stripe_price_id_monthly: formData.stripe_price_id_monthly || null,
        stripe_price_id_yearly: formData.stripe_price_id_yearly || null,
        stripe_price_id_one_time: formData.stripe_price_id_one_time || null,
        sort_order: formData.sort_order,
        is_trial: formData.is_trial,
        is_popular: formData.is_popular,
        trial_duration_days: formData.trial_duration_days,
        order_reset_frequency: formData.order_reset_frequency,
        slug: formData.slug.trim() || null,
        short_description: formData.short_description.trim() || null,
        long_description: formData.long_description.trim() || null,
        best_for: formData.best_for.trim() || null,
        badge_text: formData.badge_text.trim() || null,
        cta_text: formData.cta_text.trim() || null,
        is_public: formData.is_public,
        trial_requires_card: formData.trial_requires_card,
        stripe_product_id: formData.stripe_product_id.trim() || null,
        updated_at: new Date().toISOString(),
      };

      await mutateAdminPlanConfig({
        resource: 'plans',
        action: editingPlan ? 'update' : 'create',
        id: editingPlan?.id,
        payload: planData,
      });

      setIsDialogOpen(false);
      fetchPlans();
      toast.success(editingPlan ? 'Plan updated successfully' : 'Plan created successfully');
    } catch (error) {
      console.error('Error saving plan:', error);
      toast.error('Failed to save plan');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeactivatePlan = async () => {
    if (!deletingPlan) return;
    try {
      await mutateAdminPlanConfig({
        resource: 'plans',
        action: 'update',
        id: deletingPlan.id,
        payload: { is_active: false },
      });
      setPlans(plans.map(p => p.id === deletingPlan.id ? { ...p, is_active: false } : p));
      setDeletingPlan(null);
      toast.success('Plan deactivated');
    } catch (error) {
      console.error('Error deactivating plan:', error);
      toast.error('Failed to deactivate plan');
    }
  };

  const handleArchivePlan = async () => {
    if (!archivingPlan) return;
    try {
      await mutateAdminPlanConfig({
        resource: 'plans',
        action: 'update',
        id: archivingPlan.id,
        payload: { archived_at: new Date().toISOString(), is_public: false },
      });
      setArchivingPlan(null);
      fetchPlans();
      toast.success('Plan archived and hidden from pricing page.');
    } catch (error) {
      console.error('Error archiving plan:', error);
      toast.error('Failed to archive plan');
    }
  };

  const togglePlanStatus = async (planId: string, isActive: boolean) => {
    try {
      await mutateAdminPlanConfig({
        resource: 'plans',
        action: 'update',
        id: planId,
        payload: { is_active: !isActive },
      });
      setPlans(plans.map(p => p.id === planId ? { ...p, is_active: !isActive } : p));
      toast.success(`Plan ${!isActive ? 'enabled' : 'disabled'}`);
    } catch (error) {
      console.error('Error updating plan:', error);
      toast.error('Failed to update plan');
    }
  };

  const limit = (n: number) => (n === -1 ? 'Unlimited' : n.toLocaleString('en-US'));
  const columns: Column<Plan>[] = [
    {
      id: 'plan',
      header: 'Plan',
      cell: (p) => (
        <div className="max-w-[180px] sm:max-w-[260px]">
          <span className="block truncate font-medium">eBay {p.display_name}</span>
          {p.short_description && <span className="block truncate text-xs text-muted-foreground" title={p.short_description}>{p.short_description}</span>}
        </div>
      ),
    },
    { id: 'monthly', header: 'Monthly', className: 'text-right tabular-nums', cell: (p) => `$${p.price_monthly}` },
    { id: 'yearly', header: 'Yearly', from: 'lg', className: 'text-right tabular-nums', cell: (p) => (p.price_yearly ? `$${p.price_yearly}` : '–') },
    { id: 'credits', header: 'Credits', from: 'lg', className: 'text-right tabular-nums', cell: (p) => limit(p.credits_per_month) },
    { id: 'listings', header: 'Listings', from: 'lg', className: 'text-right tabular-nums', cell: (p) => limit(p.max_listings) },
    { id: 'users', header: 'Accounts', from: 'sm', className: 'text-right tabular-nums', cell: (p) => p.accounts },
    {
      id: 'status',
      header: 'Status',
      from: 'sm',
      cell: (p) =>
        p.archived_at ? <StatusBadge value="Archived" /> : !p.is_active ? <StatusBadge value="Off" /> : p.is_public ? <StatusBadge value="On sale" tone="green" /> : <StatusBadge value="Hidden" />,
    },
    {
      id: 'actions',
      header: <span className="sr-only">Actions</span>,
      cell: (p) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-9 w-9" aria-label={`Actions for ${p.display_name}`}><MoreHorizontal className="h-4 w-4" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => { setEditingPlan(p); setIsDialogOpen(true); }}>Edit</DropdownMenuItem>
            <DropdownMenuItem asChild><Link to="/plans/features">Features</Link></DropdownMenuItem>
            <DropdownMenuItem asChild><Link to={`/plans/${p.id}/prices`}>Prices</Link></DropdownMenuItem>
            {p.is_active
              ? <DropdownMenuItem onClick={() => setDeletingPlan(p)}>Turn off</DropdownMenuItem>
              : <DropdownMenuItem onClick={() => togglePlanStatus(p.id, p.is_active)}>Turn on</DropdownMenuItem>}
            {!p.archived_at && <DropdownMenuItem onClick={() => setArchivingPlan(p)}>Archive</DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Plans"
        description="What customers can buy"
        actions={<Button size="sm" className="h-9 text-[13px]" onClick={() => { setEditingPlan(null); setIsDialogOpen(true); }}>Add plan</Button>}
      />
      <section className={cardClass}>
        <DataTable<Plan> columns={columns} rows={plans} rowKey={(p) => p.id} isLoading={isLoading} isError={failed} onRetry={fetchPlans} emptyTitle="No plans yet" />
      </section>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" style={{ borderRadius: 12, borderColor: sb.hairline }}>
          <DialogHeader>
            <DialogTitle style={{ fontSize: 18, fontWeight: 500, color: sb.ink }}>{editingPlan ? 'Edit Plan' : 'Create New Plan'}</DialogTitle>
            <DialogDescription style={{ fontSize: 13, color: sb.inkMute }}>Configure the plan details and pricing</DialogDescription>
          </DialogHeader>
          <PlanForm
            plan={editingPlan}
            onSave={handleSavePlan}
            onCancel={() => setIsDialogOpen(false)}
            isSaving={isSaving}
          />
        </DialogContent>
      </Dialog>

      {/* Deactivate Confirmation */}
      <AlertDialog open={!!deletingPlan} onOpenChange={() => setDeletingPlan(null)}>
        <AlertDialogContent style={{ borderRadius: 12, borderColor: sb.hairline }}>
          <AlertDialogHeader>
            <AlertDialogTitle style={{ color: sb.ink }}>Turn this plan off?</AlertDialogTitle>
            <AlertDialogDescription style={{ color: sb.inkMute }}>
              {deletingPlan?.display_name} will no longer appear on the pricing page.
              Current customers keep access until their period ends.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel style={{ borderRadius: 6, borderColor: sb.hairline, color: sb.ink }}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeactivatePlan} style={{ background: sb.primary, color: sb.onPrimary, borderRadius: 6 }}>Turn off</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Archive Confirmation */}
      <AlertDialog open={!!archivingPlan} onOpenChange={() => setArchivingPlan(null)}>
        <AlertDialogContent style={{ borderRadius: 12, borderColor: sb.hairline }}>
          <AlertDialogHeader>
            <AlertDialogTitle style={{ color: sb.ink }}>Archive this plan?</AlertDialogTitle>
            <AlertDialogDescription style={{ color: sb.inkMute }}>
              {archivingPlan?.display_name} is hidden from the pricing page. Current customers are not affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel style={{ borderRadius: 6, borderColor: sb.hairline, color: sb.ink }}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleArchivePlan} style={{ background: sb.primary, color: sb.onPrimary, borderRadius: 6 }}>
              Archive
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// Plan Form Component styled with Supabase Tokens
function PlanForm({
  plan,
  onSave,
  onCancel,
  isSaving,
}: {
  plan: Plan | null;
  onSave: (formData: PlanFormData) => void;
  onCancel: () => void;
  isSaving: boolean;
}) {
  const [formData, setFormData] = useState<PlanFormData>({
    name: plan?.name || '',
    display_name: plan?.display_name || '',
    price_monthly: plan?.price_monthly || 0,
    price_yearly: plan?.price_yearly || 0,
    features: plan?.features?.join('\n') || '',
    is_active: plan?.is_active ?? true,
    stripe_price_id_monthly: plan?.stripe_price_id_monthly || '',
    stripe_price_id_yearly: plan?.stripe_price_id_yearly || '',
    stripe_price_id_one_time: plan?.stripe_price_id_one_time || '',
    sort_order: plan?.sort_order ?? 0,
    is_trial: plan?.is_trial ?? false,
    is_popular: plan?.is_popular ?? false,
    trial_duration_days: plan?.trial_duration_days ?? 14,
    order_reset_frequency: plan?.order_reset_frequency ?? 'monthly',
    slug: plan?.slug || '',
    short_description: plan?.short_description || '',
    long_description: plan?.long_description || '',
    best_for: plan?.best_for || '',
    badge_text: plan?.badge_text || '',
    cta_text: plan?.cta_text || '',
    is_public: plan?.is_public ?? true,
    trial_requires_card: plan?.trial_requires_card ?? false,
    stripe_product_id: plan?.stripe_product_id || '',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" style={{ fontFamily: "Inter, 'Helvetica Neue', Helvetica, Arial, sans-serif" }}>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="name" style={{ fontSize: 13, fontWeight: 500, color: sb.ink }}>Internal Name</Label>
          <Input id="name" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="e.g., starter" required style={{ borderRadius: 6, borderColor: sb.hairline }} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="display_name" style={{ fontSize: 13, fontWeight: 500, color: sb.ink }}>Display Name</Label>
          <Input id="display_name" value={formData.display_name} onChange={(e) => setFormData({ ...formData, display_name: e.target.value })} placeholder="e.g., Starter Plan" required style={{ borderRadius: 6, borderColor: sb.hairline }} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="slug" style={{ fontSize: 13, fontWeight: 500, color: sb.ink }}>Slug (URL-safe)</Label>
          <Input id="slug" value={formData.slug} onChange={(e) => setFormData({ ...formData, slug: e.target.value })} placeholder="e.g., starter" style={{ borderRadius: 6, borderColor: sb.hairline }} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="badge_text" style={{ fontSize: 13, fontWeight: 500, color: sb.ink }}>Badge Text</Label>
          <Input id="badge_text" value={formData.badge_text} onChange={(e) => setFormData({ ...formData, badge_text: e.target.value })} placeholder="e.g., Most Popular, Best Value" style={{ borderRadius: 6, borderColor: sb.hairline }} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="short_description" style={{ fontSize: 13, fontWeight: 500, color: sb.ink }}>Short Description</Label>
        <Input id="short_description" value={formData.short_description} onChange={(e) => setFormData({ ...formData, short_description: e.target.value })} placeholder="One-line plan pitch" style={{ borderRadius: 6, borderColor: sb.hairline }} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="long_description" style={{ fontSize: 13, fontWeight: 500, color: sb.ink }}>Long Description</Label>
        <Textarea id="long_description" value={formData.long_description} onChange={(e) => setFormData({ ...formData, long_description: e.target.value })} rows={2} placeholder="Detailed description (optional)" style={{ borderRadius: 6, borderColor: sb.hairline }} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="best_for" style={{ fontSize: 13, fontWeight: 500, color: sb.ink }}>Best For</Label>
          <Input id="best_for" value={formData.best_for} onChange={(e) => setFormData({ ...formData, best_for: e.target.value })} placeholder="e.g., Growing sellers" style={{ borderRadius: 6, borderColor: sb.hairline }} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="cta_text" style={{ fontSize: 13, fontWeight: 500, color: sb.ink }}>CTA Button Text</Label>
          <Input id="cta_text" value={formData.cta_text} onChange={(e) => setFormData({ ...formData, cta_text: e.target.value })} placeholder="e.g., Get Started with Starter" style={{ borderRadius: 6, borderColor: sb.hairline }} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="price_monthly" style={{ fontSize: 13, fontWeight: 500, color: sb.ink }}>Monthly Price ($)</Label>
          <Input id="price_monthly" type="number" step="0.01" min="0" value={formData.price_monthly} onChange={(e) => setFormData({ ...formData, price_monthly: parseFloat(e.target.value) || 0 })} style={{ borderRadius: 6, borderColor: sb.hairline }} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="price_yearly" style={{ fontSize: 13, fontWeight: 500, color: sb.ink }}>Yearly Price ($)</Label>
          <Input id="price_yearly" type="number" step="0.01" min="0" value={formData.price_yearly} onChange={(e) => setFormData({ ...formData, price_yearly: parseFloat(e.target.value) || 0 })} style={{ borderRadius: 6, borderColor: sb.hairline }} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="features" style={{ fontSize: 13, fontWeight: 500, color: sb.ink }}>Extra lines for the plan card (one per line)</Label>
        <Textarea id="features" value={formData.features} onChange={(e) => setFormData({ ...formData, features: e.target.value })} placeholder="7-day full trial for $1" rows={3} style={{ borderRadius: 6, borderColor: sb.hairline }} />
        <p style={{ fontSize: 11, color: sb.inkMute }}>Limits and features are added to the card from the Features tab.</p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="stripe_monthly" style={{ fontSize: 13, fontWeight: 500, color: sb.ink }}>Stripe Monthly Price ID</Label>
          <Input id="stripe_monthly" value={formData.stripe_price_id_monthly} onChange={(e) => setFormData({ ...formData, stripe_price_id_monthly: e.target.value })} placeholder="price_..." style={{ borderRadius: 6, borderColor: sb.hairline }} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="stripe_yearly" style={{ fontSize: 13, fontWeight: 500, color: sb.ink }}>Stripe Yearly Price ID</Label>
          <Input id="stripe_yearly" value={formData.stripe_price_id_yearly} onChange={(e) => setFormData({ ...formData, stripe_price_id_yearly: e.target.value })} placeholder="price_..." style={{ borderRadius: 6, borderColor: sb.hairline }} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="stripe_one_time" style={{ fontSize: 13, fontWeight: 500, color: sb.ink }}>Stripe One-Time Price ID (trial $1)</Label>
          <Input id="stripe_one_time" value={formData.stripe_price_id_one_time} onChange={(e) => setFormData({ ...formData, stripe_price_id_one_time: e.target.value })} placeholder="price_..." style={{ borderRadius: 6, borderColor: sb.hairline }} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="stripe_product_id" style={{ fontSize: 13, fontWeight: 500, color: sb.ink }}>Stripe Product ID</Label>
          <Input id="stripe_product_id" value={formData.stripe_product_id} onChange={(e) => setFormData({ ...formData, stripe_product_id: e.target.value })} placeholder="prod_..." style={{ borderRadius: 6, borderColor: sb.hairline }} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="sort_order" style={{ fontSize: 13, fontWeight: 500, color: sb.ink }}>Sort Order</Label>
          <Input id="sort_order" type="number" min="0" value={formData.sort_order} onChange={(e) => setFormData({ ...formData, sort_order: parseInt(e.target.value) || 0 })} style={{ borderRadius: 6, borderColor: sb.hairline }} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="order_reset" style={{ fontSize: 13, fontWeight: 500, color: sb.ink }}>Order Reset Frequency</Label>
          <select id="order_reset" className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm" value={formData.order_reset_frequency} onChange={(e) => setFormData({ ...formData, order_reset_frequency: e.target.value })} style={{ borderRadius: 6, borderColor: sb.hairline, color: sb.ink }}>
            <option value="daily">Daily</option>
            <option value="monthly">Monthly</option>
            <option value="never">Never (Accumulating)</option>
          </select>
        </div>
      </div>

      {/* Toggles */}
      <div className="border-t pt-4 mt-4" style={{ borderColor: sb.hairlineCool }}>
        <h4 className="font-medium mb-3" style={{ fontSize: 14, color: sb.ink }}>Plan Configuration</h4>
        <div className="grid grid-cols-2 gap-4">
          {[
            { id: 'is_trial', label: 'Trial Plan', field: 'is_trial' as const },
            { id: 'is_popular', label: 'Most Popular', field: 'is_popular' as const },
            { id: 'is_public', label: 'Publicly visible', field: 'is_public' as const },
            { id: 'trial_requires_card', label: 'Trial requires card', field: 'trial_requires_card' as const },
          ].map(({ id, label, field }) => (
            <div key={id} className="flex items-center gap-2">
              <Switch id={id} checked={Boolean(formData[field])} onCheckedChange={(checked) => setFormData({ ...formData, [field]: checked })} />
              <Label htmlFor={id} style={{ fontSize: 13, color: sb.ink }}>{label}</Label>
            </div>
          ))}
        </div>

        {formData.is_trial && (
          <div className="space-y-2 mt-4">
            <Label htmlFor="trial_duration" style={{ fontSize: 13, color: sb.ink }}>Trial Duration (days)</Label>
            <Input id="trial_duration" type="number" min="1" max="365" value={formData.trial_duration_days} onChange={(e) => setFormData({ ...formData, trial_duration_days: parseInt(e.target.value) || 14 })} style={{ borderRadius: 6, borderColor: sb.hairline }} />
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 pt-2">
        <Switch id="is_active" checked={formData.is_active} onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })} />
        <Label htmlFor="is_active" style={{ fontSize: 13, color: sb.ink }}>Plan is active</Label>
      </div>

      <DialogFooter className="gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel} style={{ borderRadius: 6, borderColor: sb.hairline, color: sb.ink }}>Cancel</Button>
        <Button type="submit" disabled={isSaving} style={{ background: sb.primary, color: sb.onPrimary, borderRadius: 6, fontWeight: 500 }}>
          {isSaving ? (
            <><RefreshCw className="h-4 w-4 mr-2 animate-spin" />Saving...</>
          ) : (
            plan ? 'Update Plan' : 'Create Plan'
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}
