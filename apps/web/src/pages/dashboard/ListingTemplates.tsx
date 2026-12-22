import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { templatePreview } from '@repo/config/listingTemplate';
import { useAuth } from '@repo/auth/hooks/useAuth';
import { Badge } from '@repo/ui/components/ui/badge';
import { Button } from '@repo/ui/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@repo/ui/components/ui/dialog';
import { cn } from '@repo/ui/lib/utils';
import { activeTemplate, chooseListingTemplate, fetchChosenTemplateId, fetchListingTemplates, type ListingTemplate } from '@/utils/listingTemplates';

/** The template as a buyer sees it; the sandbox keeps its code and styles to itself. */
const Preview = ({ template, className }: { template: ListingTemplate; className: string }) => (
  <iframe title={`Preview of ${template.name}`} sandbox="" srcDoc={templatePreview(template.html)} className={cn('bg-white', className)} />
);

export default function ListingTemplates() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState<ListingTemplate | null>(null);
  const templates = useQuery({ queryKey: ['listing-templates', user?.id], enabled: !!user, queryFn: fetchListingTemplates });
  const chosen = useQuery({ queryKey: ['listing-template-choice', user?.id], enabled: !!user, queryFn: () => fetchChosenTemplateId(user!.id) });
  const choose = useMutation({
    mutationFn: (id: string) => chooseListingTemplate(user!.id, id),
    onSuccess: (_, id) => {
      queryClient.setQueryData(['listing-template-choice', user?.id], id);
      toast.success('New listings use this template');
    },
    onError: () => toast.error('Your choice could not be saved. Please try again.'),
  });
  const active = templates.data && !chosen.isLoading ? activeTemplate(templates.data, chosen.data ?? null) : undefined;

  const action = (t: ListingTemplate) =>
    t.allowed ? (
      <Button size="sm" disabled={choose.isPending || t.id === active?.id} onClick={() => choose.mutate(t.id)}>
        {choose.isPending && choose.variables === t.id && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {t.id === active?.id ? 'In use' : 'Use template'}
      </Button>
    ) : (
      <Button size="sm" asChild><Link to="/dashboard/ebay/subscription">Upgrade to use</Link></Button>
    );

  return (
    <div className="max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Listing Template</h1>
        <p className="mt-1 text-sm text-muted-foreground">How the description of your new eBay listings looks. Published listings stay as they are.</p>
      </div>

      {templates.isLoading || chosen.isLoading ? (
        <div className="flex h-64 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : templates.isError || chosen.isError ? (
        <div className="rounded-xl border border-border p-10 text-center text-sm">
          <p>The templates could not be loaded.</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => { void templates.refetch(); void chosen.refetch(); }}>Try again</Button>
        </div>
      ) : (
        <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {templates.data?.map((t) => (
            <li key={t.id} className={cn('flex flex-col overflow-hidden rounded-xl border bg-card', t.id === active?.id ? 'border-primary' : 'border-border')}>
              <div className="h-48 overflow-hidden border-b border-border bg-white" aria-hidden="true">
                <Preview template={t} className="pointer-events-none h-[384px] w-[200%] origin-top-left scale-50" />
              </div>
              <div className="flex-1 space-y-1 p-4">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-sm font-semibold">{t.name}</h2>
                  {!t.allowed && <Badge variant="secondary">Higher plan</Badge>}
                </div>
                <p className="text-sm text-muted-foreground">{t.description}</p>
              </div>
              <div className="flex gap-2 p-4 pt-0">
                {action(t)}
                <Button size="sm" variant="outline" onClick={() => setOpen(t)}>Preview</Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="flex h-[85vh] max-w-4xl flex-col">
          <DialogHeader>
            <DialogTitle>{open?.name}</DialogTitle>
            <DialogDescription>Shown with a sample product</DialogDescription>
          </DialogHeader>
          {open && <Preview template={open} className="min-h-0 w-full flex-1 rounded-lg border border-border" />}
          <div className="flex justify-end">{open && action(open)}</div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
