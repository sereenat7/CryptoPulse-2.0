import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import EnterpriseLayout from './components/EnterpriseLayout';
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
      <div style={{ fontSize: '4rem', fontWeight: 900, color: '#FFD400', fontFamily: "'Anton', 'Bebas Neue', sans-serif" }}>404</div>
      <h2 style={{ color: 'var(--text-primary)', marginBottom: '1rem' }}>PAGE NOT FOUND</h2>
      <p style={{ color: 'var(--text-muted)', marginBottom: '2rem' }}>The page you're looking for doesn't exist.</p>
      <a href="/" style={{
        display: 'inline-block', padding: '0.75rem 1.5rem',
        background: '#FFD400', color: '#111111', textDecoration: 'none',
        border: '3px solid #000000', borderRadius: '8px',
        boxShadow: '4px 4px 0px #000000', fontWeight: 800,
        textTransform: 'uppercase',
      }}>Return to CryptoPulse</a>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        {/* STANDALONE PRESENTATION (fullscreen, no layout) */}
        <Route path="presentation" element={<Presentation />} />
        <Route path="presentation/:scanId" element={<Presentation />} />

        {/* ENTERPRISE PORTAL — sidebar layout */}
        <Route element={<EnterpriseLayout />}>
          <Route path="enterprise" element={<Enterprise />} />
          <Route path="scan/:scanId" element={<Scanning />} />
          <Route path="results/:scanId" element={<Results />} />
          <Route path="ecosystem/:scanId" element={<EcosystemGraph />} />
          <Route path="reports/:scanId" element={<Reports />} />
          <Route path="settings" element={<RequireAuth><Settings /></RequireAuth>} />
          <Route path="dashboard" element={
            <RequireAuth>
              <Dashboard />
            </RequireAuth>
          } />
        </Route>

        {/* CITIZEN PORTAL — header + footer layout */}
        <Route path="/" element={<Layout />}>
          <Route index element={<CitizenHome />} />
          <Route path="check/:bankId" element={<BankVerdict />} />
          <Route path="leaderboard" element={<Leaderboard />} />

          {/* Auth pages */}
          <Route path="login" element={<Login />} />
          <Route path="signup" element={<Signup />} />

          {/* Public info pages */}
          <Route path="pricing" element={<Pricing />} />
          <Route path="methodology" element={<Methodology />} />
          <Route path="responsible-scanning" element={<ResponsibleScanning />} />
          <Route path="api-docs" element={<ApiDocs />} />
          <Route path="threat-intelligence" element={<ThreatIntelligence />} />

          {/* 404 */}
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
