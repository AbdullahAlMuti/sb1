import { useState, type ReactNode } from 'react';
import { Lock, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@repo/ui/components/ui/button';
import { featureLabel, type SwitchKey } from '@repo/config/features';
import { useEntitlement } from '@repo/auth/hooks/useEntitlement';
import { useFeatureAccess } from '@repo/auth/hooks/useFeatureAccess';
import { UpgradeModal } from './UpgradeModal';

const UPGRADE_OFFER = {
  ai_product_research: 'product-research',
  profitable_products: 'profitable-products',
} as const;

function LockedFeature({ flag, paused }: { flag: SwitchKey; paused: boolean }) {
  const navigate = useNavigate();
  const { isPaid, isTrialing } = useEntitlement();
  const [offerOpen, setOfferOpen] = useState(false);
  const offer = isPaid || isTrialing ? UPGRADE_OFFER[flag as keyof typeof UPGRADE_OFFER] : undefined;

  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] gap-6 text-center p-8">
      <div className="grid h-16 w-16 place-items-center rounded-full bg-muted">
        <Lock className="h-8 w-8 text-muted-foreground" />
      </div>
      <div>
        <h2 className="font-display text-xl font-semibold text-foreground">{featureLabel(flag)}</h2>
        <p className="mt-2 text-muted-foreground max-w-sm">
          {paused
            ? "We've paused this for everyone while we work on it. Please check back soon."
            : "This isn't part of your current plan. Upgrade to use it."}
        </p>
      </div>
      {!paused && (
        <Button onClick={() => (offer ? setOfferOpen(true) : navigate(isPaid || isTrialing ? '/dashboard/ebay/subscription' : '/choose-plan'))}>
          Upgrade plan
        </Button>
      )}
      {offer && <UpgradeModal isOpen={offerOpen} onClose={() => setOfferOpen(false)} feature={offer} />}
    </div>
  );
}

/** Shows its children only to customers who may use the feature. */
export function FeatureGate({ flag, children }: { flag: SwitchKey; children: ReactNode }) {
  const { status, isLoading } = useFeatureAccess();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[200px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }
  const state = status(flag);
  return state === 'on' ? <>{children}</> : <LockedFeature flag={flag} paused={state === 'paused'} />;
}

// A page inside the gate is a page the customer may use in full, so there is no
// half-open preview any more. Profitable Products still calls these two.
export const useFeatureGate = () => ({ gateAction: (action: () => void) => action() });

export function TeaserWrapper({ children, containerClassName }: {
  children: ReactNode;
  totalCount: number;
  feature: string;
  containerClassName?: string;
}) {
  return <div className={containerClassName}>{children}</div>;
}
