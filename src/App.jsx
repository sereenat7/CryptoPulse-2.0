import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import { AuthProvider, RequireAuth } from './contexts/AuthContext';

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
import Dashboard from './pages/Dashboard';

// Auth Pages
import Login from './pages/Login';
import Signup from './pages/Signup';

// Other Pages
import Pricing from './pages/Pricing';
import Methodology from './pages/Methodology';
import ResponsibleScanning from './pages/ResponsibleScanning';
import ApiDocs from './pages/ApiDocs';
import ThreatIntelligence from './pages/ThreatIntelligence';

function NotFound() {
  return (
    <div style={{ textAlign: 'center', padding: '6rem 2rem' }}>
      <div style={{ fontSize: '4rem', fontWeight: 800, color: 'var(--accent-cyan)', fontFamily: 'var(--font-mono)' }}>404</div>
      <h2 style={{ color: 'var(--text-primary)', marginBottom: '1rem' }}>Page Not Found</h2>
      <p style={{ color: 'var(--text-muted)', marginBottom: '2rem' }}>The quantum realm you're looking for doesn't exist.</p>
      <a href="/" style={{ color: 'var(--accent-cyan)', textDecoration: 'none' }}>Return to CryptoPulse</a>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        {/* STANDALONE PRESENTATION (no Layout chrome -- fullscreen deck for hackathon demo) */}
        <Route path="presentation" element={<Presentation />} />
        <Route path="presentation/:scanId" element={<Presentation />} />

        <Route path="/" element={<Layout />}>
          {/* CITIZEN PORTAL (PUBLIC) */}
          <Route index element={<CitizenHome />} />
          <Route path="check/:bankId" element={<BankVerdict />} />
          <Route path="leaderboard" element={<Leaderboard />} />

          {/* AUTH PAGES */}
          <Route path="login" element={<Login />} />
          <Route path="signup" element={<Signup />} />

          {/* ENTERPRISE PORTAL */}
          <Route path="enterprise" element={<Enterprise />} />
          <Route path="scan/:scanId" element={<Scanning />} />
          <Route path="results/:scanId" element={<Results />} />
          <Route path="ecosystem/:scanId" element={<EcosystemGraph />} />
          <Route path="reports/:scanId" element={<Reports />} />
          <Route path="settings" element={<RequireAuth><Settings /></RequireAuth>} />

          {/* DASHBOARD (AUTH REQUIRED) */}
          <Route path="dashboard" element={
            <RequireAuth>
              <Dashboard />
            </RequireAuth>
          } />

          {/* OTHER PUBLIC PAGES */}
          <Route path="pricing" element={<Pricing />} />
          <Route path="methodology" element={<Methodology />} />
          <Route path="responsible-scanning" element={<ResponsibleScanning />} />
          <Route path="api-docs" element={<ApiDocs />} />
          <Route path="threat-intelligence" element={<ThreatIntelligence />} />

          {/* 404 CATCH-ALL */}
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
