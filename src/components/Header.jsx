import { Link, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';

export default function Header() {
    const location = useLocation();

    return (
        <header style={{
            padding: '1.5rem 0',
            borderBottom: '1px solid var(--border-color)',
            background: 'rgba(5, 5, 5, 0.8)',
            backdropFilter: 'blur(12px)',
            position: 'sticky',
            top: 0,
            zIndex: 100
        }}>
            <div className="container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', textDecoration: 'none', color: 'white' }}>
                    <img src="/logo.png" alt="Logo" style={{ width: '36px', height: '36px', borderRadius: '8px', boxShadow: '0 0 10px rgba(59, 130, 246, 0.5)' }} />
                    <span className="cyberpunk-glitch" style={{ fontSize: '1.4rem' }}>
                        CryptoPulse
                    </span>
                </Link>

                <nav style={{ display: 'flex', gap: '1.5rem', alignItems: 'center' }}>
                    <Link to="/about" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '0.9rem' }}>About</Link>
                    <Link to="/docs" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '0.9rem' }}>Docs</Link>
                    <Link to="/api" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '0.9rem' }}>API</Link>
                    <button className="btn btn-outline" style={{ fontSize: '0.9rem', padding: '0.5rem 1.25rem' }}>Sign In</button>
                </nav>
            </div>
        </header>
    );
}
