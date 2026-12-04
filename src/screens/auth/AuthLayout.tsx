import type { ReactNode } from 'react';
import { Lattice } from '../../components/Lattice';

export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="shell">
      <Lattice />
      <main className="main auth-main">
        <div className="auth-brand" aria-hidden="true">Nexus AI</div>
        <section className="card auth-card">
          <h1>{title}</h1>
          {children}
        </section>
      </main>
    </div>
  );
}
