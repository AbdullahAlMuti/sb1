import { useCallback, useEffect, useState } from 'react';
import { format, formatDistanceToNow } from 'date-fns';
import { toast } from 'sonner';
import { AlertTriangle, Loader2, Plus, RefreshCw, X } from 'lucide-react';
import { useAuth } from '@repo/auth';
import { supabase } from '@repo/api-client/supabase/client';
import { Button } from '@repo/ui/components/ui/button';
import { Input } from '@repo/ui/components/ui/input';
import { Label } from '@repo/ui/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@repo/ui/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@repo/ui/components/ui/select';
import { useEbayConnection } from '@/hooks/useEbayConnection';
import { EVERY_HOURS, MAX_TIMES, syncErrorText, syncMode, type OrderSyncSettings, type SyncMode } from '@/lib/order-sync';

const settingsTable = () => supabase.from('user_ebay_settings' as any) as any;

const OPTIONS: { value: SyncMode; title: string; text: string }[] = [
  { value: 'off', title: 'Off', text: 'Orders sync only when you press Sync now.' },
  { value: 'interval', title: 'Every few hours', text: 'The first sync starts when you save.' },
  { value: 'times', title: 'At set times', text: 'Orders sync at the times you choose, every day.' },
];

export function EbaySyncSettings() {
  const { user } = useAuth();
  const userId = user?.id;
  const { isInstalled, isChecking, isSyncing, syncStatus, syncNow } = useEbayConnection();

  const [saved, setSaved] = useState<OrderSyncSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<SyncMode>('off');
  const [hours, setHours] = useState(6);
  const [times, setTimes] = useState<string[]>(['09:00']);

  const load = useCallback(async () => {
    if (!userId) return null;
    const { data, error } = await settingsTable().select('*').eq('user_id', userId).maybeSingle();
    setFailed(!!error);
    if (error) return null;
    setSaved(data);
    return data as OrderSyncSettings | null;
  }, [userId]);

  const show = useCallback((row: OrderSyncSettings | null) => {
    setMode(syncMode(row));
    if (row?.sync_every_hours) setHours(row.sync_every_hours);
    if (row?.sync_times?.length) setTimes(row.sync_times);
  }, []);

  useEffect(() => {
    let stale = false;
    load().then((row) => {
      if (stale) return;
      show(row);
      setLoading(false);
    });
    return () => { stale = true; };
  }, [load, show]);

  // A sync just ended: show its result, without touching unsaved choices.
  useEffect(() => {
    if (!isSyncing) load();
  }, [isSyncing, load]);

  const chosenTimes = [...new Set(times.filter(Boolean))].sort();
  const savedMode = syncMode(saved);
  const changed = mode !== savedMode
    || (mode === 'interval' && hours !== saved?.sync_every_hours)
    || (mode === 'times' && chosenTimes.join() !== (saved?.sync_times ?? []).join());

  // The schedule can also be changed from the button on eBay: catch up when the seller
  // comes back to this page, unless they are in the middle of choosing here.
  useEffect(() => {
    if (changed || saving) return;
    let stale = false;
    const catchUp = () => {
      if (!document.hidden) load().then((row) => { if (row && !stale) show(row); });
    };
    document.addEventListener('visibilitychange', catchUp);
    return () => { stale = true; document.removeEventListener('visibilitychange', catchUp); };
  }, [changed, saving, load, show]);

  const save = async () => {
    if (!userId) return;
    if (mode === 'times' && chosenTimes.length === 0) {
      toast.error('Add at least one time.');
      return;
    }
    setSaving(true);
    const now = new Date().toISOString();
    const { error } = await settingsTable().upsert({
      user_id: userId,
      updated_at: now,
      ...(mode === 'off'
        ? { is_sync_enabled: false }
        : {
            is_sync_enabled: true,
            schedule_mode: mode,
            schedule_saved_at: now,
            ...(mode === 'interval' ? { sync_every_hours: hours } : { sync_times: chosenTimes }),
          }),
    });
    setSaving(false);
    if (error) {
      console.error('Saving the order sync schedule failed:', error);
      toast.error('The schedule could not be saved. Please try again.');
      return;
    }
    if (mode === 'times') setTimes(chosenTimes);
    await load();
    window.postMessage({ type: 'SS_ORDER_SYNC_SCHEDULE_SAVED' }, window.location.origin);
    toast.success(mode === 'off' ? 'Automatic sync is off' : 'Schedule saved');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8" role="status" aria-label="Loading">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const last = saved?.last_success_at ? new Date(saved.last_success_at) : null;
  const next = savedMode !== 'off' && syncStatus?.enabled && syncStatus.nextAt ? new Date(syncStatus.nextAt) : null;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  return (
    <section className="space-y-5" aria-labelledby="order-sync-title">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h2 id="order-sync-title" className="text-lg font-semibold text-foreground">eBay order sync</h2>
          <p className="text-sm text-muted-foreground">
            {last
              ? <span title={format(last, 'PPpp')}>Last synced {formatDistanceToNow(last, { addSuffix: true })}</span>
              : 'Choose when your orders sync from eBay.'}
            {next && <> · Next sync {next.getTime() <= Date.now() + 60_000 ? 'in a moment' : format(next, 'EEE, MMM d, h:mm a')}</>}
          </p>
        </div>
        <Button variant="outline" size="sm" className="gap-2 self-start" onClick={syncNow} disabled={isSyncing || isChecking}>
          <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
          {isSyncing ? 'Syncing…' : 'Sync now'}
        </Button>
      </div>

      {(failed || saved?.last_error_code || (!isChecking && !isInstalled)) && (
        <p className="flex items-start gap-2 rounded-md bg-amber-500/10 px-3 py-2 text-sm text-foreground" role="status">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          {failed
            ? 'Your sync settings could not be loaded. Refresh the page to try again.'
            : !isChecking && !isInstalled
              ? 'The SellerSuit extension is not running in this browser. Orders sync only from a browser that has it.'
              : syncErrorText(saved!.last_error_code!)}
        </p>
      )}

      <div className="space-y-3">
        <Label id="auto-sync-label" className="text-sm font-medium">Automatic sync</Label>
        <RadioGroup
          value={mode}
          onValueChange={(v) => setMode(v as SyncMode)}
          aria-labelledby="auto-sync-label"
          className="gap-0 divide-y divide-border rounded-lg border border-border"
        >
          {OPTIONS.map((o) => (
            <div key={o.value} className="px-4 py-3">
              <div className="flex items-start gap-3">
                <RadioGroupItem value={o.value} id={`sync-${o.value}`} className="mt-0.5" />
                <Label htmlFor={`sync-${o.value}`} className="flex-1 cursor-pointer space-y-0.5 font-normal">
                  <span className="block text-sm font-medium leading-5">{o.title}</span>
                  <span className="block text-sm leading-5 text-muted-foreground">{o.text}</span>
                </Label>
              </div>

              {o.value === 'interval' && mode === 'interval' && (
                <div className="ml-7 mt-3">
                  <Select value={String(hours)} onValueChange={(v) => setHours(Number(v))}>
                    <SelectTrigger className="h-9 w-full sm:w-48" aria-label="How often"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {EVERY_HOURS.map((h) => (
                        <SelectItem key={h} value={String(h)}>{h === 1 ? 'Every hour' : `Every ${h} hours`}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {o.value === 'times' && mode === 'times' && (
                <div className="ml-7 mt-3 space-y-2">
                  <div className="flex flex-wrap gap-2">
                    {times.map((t, i) => (
                      <div key={i} className="flex items-center gap-1">
                        <Input
                          type="time"
                          value={t}
                          onChange={(e) => setTimes(times.map((x, j) => (j === i ? e.target.value : x)))}
                          aria-label={`Sync time ${i + 1}`}
                          className="h-9 w-32"
                        />
                        {times.length > 1 && (
                          <Button
                            variant="ghost" size="icon" className="h-9 w-8 text-muted-foreground"
                            onClick={() => setTimes(times.filter((_, j) => j !== i))}
                            aria-label={`Remove sync time ${i + 1}`}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    ))}
                    {times.length < MAX_TIMES && (
                      <Button variant="outline" size="sm" className="h-9 gap-1.5" onClick={() => setTimes([...times, ''])}>
                        <Plus className="h-4 w-4" /> Add time
                      </Button>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">Times follow the clock on this computer ({zone}).</p>
                </div>
              )}
            </div>
          ))}
        </RadioGroup>

        <div className="space-y-1.5 text-sm leading-5 text-muted-foreground">
          <p>
            When {mode === 'off' ? 'you press Sync now' : 'a sync is due'}, the extension uses your eBay sign-in to
            download your orders from the last 90 days and saves them to your SellerSuit account. This includes buyer
            names, usernames and shipping addresses. An eBay or SellerSuit tab may open in the background for a few
            seconds.
          </p>
          {mode !== 'off' && (
            <p>Chrome has to be open. If it is closed at sync time, orders sync the next time you open it.</p>
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <Button size="sm" onClick={save} disabled={saving || !changed || failed} className="w-full gap-2 sm:w-auto">
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {savedMode === 'off' && mode !== 'off' ? 'Agree and turn on' : 'Save'}
        </Button>
      </div>
    </section>
  );
}
