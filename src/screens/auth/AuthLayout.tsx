import type { ReactNode } from 'react';
import { Lattice } from '../../components/Lattice';
import { LanguageGlobe } from '../../i18n/LanguageGlobe';
import { AppearanceButton } from '../../theme/AppearanceButton';
import { useT } from '../../i18n/I18nProvider';

export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  const t = useT();
  return (
    <div className="shell">
      <Lattice />
      <LanguageGlobe />
      <AppearanceButton />
      <main className="main auth-main">
        <div className="auth-brand" aria-hidden="true">Nexus AI</div>
        <section className="card auth-card">
          <h1>{t(title)}</h1>
          {children}
        </section>
      </main>
    </div>
  );
}
