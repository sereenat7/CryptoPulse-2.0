import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';

// Citizen Portal Pages
import CitizenHome from './pages/CitizenHome';
import BankVerdict from './pages/BankVerdict';
import Leaderboard from './pages/Leaderboard';

// Enterprise Portal Pages
import Enterprise from './pages/Enterprise';
import Scanning from './pages/Scanning';
import Results from './pages/Results';
import EcosystemGraph from './pages/EcosystemGraph';
import Reports from './pages/Reports';
import Presentation from './pages/Presentation';
import Settings from './pages/Settings';

// Other Pages
import Pricing from './pages/Pricing';
import Methodology from './pages/Methodology';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        {/* CITIZEN PORTAL (PUBLIC) */}
        <Route index element={<CitizenHome />} />
        <Route path="check/:bankId" element={<BankVerdict />} />
        <Route path="leaderboard" element={<Leaderboard />} />
        
        {/* ENTERPRISE PORTAL (PUBLIC) */}
        <Route path="enterprise" element={<Enterprise />} />
        <Route path="scan/:scanId" element={<Scanning />} />
        <Route path="results/:scanId" element={<Results />} />
        <Route path="ecosystem/:scanId" element={<EcosystemGraph />} />
        <Route path="reports/:scanId" element={<Reports />} />
        <Route path="presentation/:scanId" element={<Presentation />} />
        <Route path="settings" element={<Settings />} />
        
        {/* OTHER PUBLIC PAGES */}
        <Route path="pricing" element={<Pricing />} />
        <Route path="methodology" element={<Methodology />} />
        
        {/* DASHBOARD (AUTH REQUIRED - Future) */}
        <Route path="dashboard" element={<div className="container" style={{ padding: '4rem 0' }}><h2 style={{ color: 'white' }}>CISO Dashboard</h2><p style={{ color: 'var(--text-secondary)' }}>Sign in required. Coming soon.</p></div>} />
      </Route>
    </Routes>
  );
}
