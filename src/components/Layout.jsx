import { Outlet } from 'react-router-dom';
import Header from './Header';

export default function Layout() {
    return (
        <>
            <Header />
            <main style={{ flex: 1, padding: '2rem 0' }}>
                <Outlet />
            </main>
            <footer style={{ padding: '2rem 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                <div className="container">
                    CryptoPulse &copy; {new Date().getFullYear()} — Quantum Migration Intelligence
                </div>
            </footer>
        </>
    );
}
