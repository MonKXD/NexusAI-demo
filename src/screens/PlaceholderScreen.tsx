import { useT } from '../i18n/I18nProvider';
import { LiveStatusCard } from '../components/LiveStatusCard';
import type { Tab } from '../roles';

// Every real screen is built in a later phase. Nothing here shows readings.
export function PlaceholderScreen({ tab, roleLabel }: { tab: Tab; roleLabel: string }) {
  const tr = useT();
  const isHome = tab.path === 'home';
  return (
    <>
      <h1>{isHome ? `Namaste, ${roleLabel}` : tab.label}</h1>
      <p className="muted">{tr('Skeleton screen. The real')} {tab.label.toLowerCase()} {tr('screen is built in Phase')} {tab.phase}.</p>
      {isHome && <LiveStatusCard />}
    </>
  );
}
