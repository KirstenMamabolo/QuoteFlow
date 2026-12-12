import { NavLink, Route, Routes } from 'react-router';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { DocumentsPage } from './pages/DocumentsPage.tsx';
import { DocumentEditorPage } from './pages/DocumentEditorPage.tsx';
import { DocumentViewPage } from './pages/DocumentViewPage.tsx';
import { ClientsPage } from './pages/ClientsPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';

const NAV = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/quotes', label: 'Quotes' },
  { to: '/invoices', label: 'Invoices' },
  { to: '/clients', label: 'Clients' },
  { to: '/settings', label: 'Settings' },
];

export function App() {
  return (
    <div className="shell">
      <aside className="sidebar no-print">
        <div className="logo">
          <span className="logo-mark" aria-hidden>
            Q
          </span>
          QuoteFlow
        </div>
        <nav>
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end}>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <p className="sidebar-foot">Quotes → invoices → paid.</p>
      </aside>
      <main className="content">
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/quotes" element={<DocumentsPage type="quote" />} />
          <Route path="/invoices" element={<DocumentsPage type="invoice" />} />
          <Route path="/quotes/new" element={<DocumentEditorPage type="quote" />} />
          <Route path="/invoices/new" element={<DocumentEditorPage type="invoice" />} />
          <Route path="/documents/:id" element={<DocumentViewPage />} />
          <Route path="/documents/:id/edit" element={<DocumentEditorPage />} />
          <Route path="/clients" element={<ClientsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<p className="empty">Page not found.</p>} />
        </Routes>
      </main>
    </div>
  );
}
