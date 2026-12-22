import { useState, useEffect, useCallback } from 'react';
import { useExtensionStatus } from './useExtensionStatus';
import { toast } from 'sonner';

const TOAST = 'order-sync'; // one toast, even when several parts of the page are listening
const GIVE_UP_AFTER = 6 * 60_000;
const post = (type: string) => window.postMessage({ type }, window.location.origin);

export interface ExtensionSyncStatus {
  running: boolean;
  enabled: boolean;
  nextAt: number | null;
}

export function useEbayConnection() {
  const { isInstalled, isChecking } = useExtensionStatus();
  const [ebayConnected, setEbayConnected] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<number | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [checkingConnection, setCheckingConnection] = useState(true);
  const [syncStatus, setSyncStatus] = useState<ExtensionSyncStatus | null>(null);

  const recheck = useCallback(() => {
    if (!isInstalled) return;
    post('CHECK_EBAY_CONNECTION');
    post('SS_GET_ORDER_SYNC_STATUS');
  }, [isInstalled]);

  useEffect(() => {
    if (isChecking) return;
    recheck();
    const timer = setTimeout(() => setCheckingConnection(false), 2000);
    return () => clearTimeout(timer);
  }, [isChecking, recheck]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const data = event.data;
      switch (data?.type) {
        case 'SELLERSUIT_EBAY_STATUS':
          setEbayConnected(!!data.connected);
          setLastSyncTime(data.lastSyncTime || null);
          setCheckingConnection(false);
          break;
        case 'SS_ORDER_SYNC_STATUS':
          if (data.success) {
            setSyncStatus({ running: !!data.running, enabled: !!data.enabled, nextAt: data.nextAt || null });
          }
          break;
        case 'TRIGGER_EBAY_SYNC':
          setIsSyncing(true);
          break;
        case 'SELLERSUIT_EBAY_SYNC_RESULT':
          setIsSyncing(false);
          if (data.success) {
            const found = [data.added && `${data.added} new`, data.updated && `${data.updated} updated`].filter(Boolean);
            toast.success(found.length ? `Orders synced: ${found.join(', ')}` : 'Orders are up to date', { id: TOAST });
          } else {
            toast.error(data.error || 'The sync did not finish. Please try again.', { id: TOAST });
          }
          recheck();
          break;
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [recheck]);

  // If the extension is reloaded mid-sync, its answer never comes.
  useEffect(() => {
    if (!isSyncing) return;
    const timer = setTimeout(() => {
      setIsSyncing(false);
      toast.error('The extension did not answer. Please try again.', { id: TOAST });
    }, GIVE_UP_AFTER);
    return () => clearTimeout(timer);
  }, [isSyncing]);

  const syncNow = useCallback(() => {
    if (!isInstalled) {
      toast.error('Install the SellerSuit extension to sync orders.', { id: TOAST });
      return;
    }
    toast.loading('Syncing orders from eBay…', { id: TOAST });
    post('TRIGGER_EBAY_SYNC');
  }, [isInstalled]);

  return {
    isInstalled,
    isChecking: isChecking || checkingConnection,
    ebayConnected,
    lastSyncTime,
    isSyncing: isSyncing || !!syncStatus?.running,
    syncStatus,
    syncNow,
    recheck,
  };
}
