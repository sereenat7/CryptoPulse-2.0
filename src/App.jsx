import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import Landing from './pages/Landing';
import Scanning from './pages/Scanning';
import Results from './pages/Results';
import EcosystemGraph from './pages/EcosystemGraph';
import Reports from './pages/Reports';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<Landing />} />
        <Route path="scan/:domain" element={<Scanning />} />
        <Route path="results/:domain" element={<Results />} />
        <Route path="ecosystem/:domain" element={<EcosystemGraph />} />
        <Route path="reports/:domain" element={<Reports />} />

        {/* Placeholder Routes */}
        <Route path="about" element={<div className="container" style={{ padding: '4rem 0' }}><h2 style={{ color: 'white' }}>About</h2><p style={{ color: 'var(--text-secondary)' }}>CryptoPulse detects post-quantum migration complexity and ecosystem risks.</p></div>} />
        <Route path="docs" element={<div className="container" style={{ padding: '4rem 0' }}><h2 style={{ color: 'white' }}>Docs</h2><p style={{ color: 'var(--text-secondary)' }}>QMS methodology explained.</p></div>} />
        <Route path="api" element={<div className="container" style={{ padding: '4rem 0' }}><h2 style={{ color: 'white' }}>API</h2><p style={{ color: 'var(--text-secondary)' }}>For developer evaluators.</p></div>} />
      </Route>
    </Routes>
  );
}
