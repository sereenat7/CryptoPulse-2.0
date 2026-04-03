import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { login as apiLogin, register as apiRegister, logout as apiLogout, getCurrentUser, isAuthenticated, getToken } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const configured = true; // Always configured in offline mode (local JWT auth)

  useEffect(() => {
    // Check for existing token / user on mount
    const storedUser = getCurrentUser();
    const hasToken = isAuthenticated();

    if (hasToken && storedUser) {
      setUser(storedUser);
    }
    setLoading(false);
  }, []);

  const signUp = useCallback(async (email, password, fullName, company) => {
    const data = await apiRegister(email, password, fullName, company);
    if (data.user) {
      setUser(data.user);
    }
    return data;
  }, []);

  const signIn = useCallback(async (email, password) => {
    const data = await apiLogin(email, password);
    if (data.user) {
      setUser(data.user);
    }
    return data;
  }, []);

  const signInWithProvider = useCallback(async () => {
    throw new Error('OAuth providers not available in offline mode');
  }, []);

  const signOut = useCallback(async () => {
    await apiLogout();
    setUser(null);
  }, []);

  const resetPassword = useCallback(async () => {
    throw new Error('Password reset not available in offline mode. Contact your administrator.');
  }, []);

  // Session object compatible with existing components
  const session = user ? { access_token: getToken(), user } : null;

  return (
    <AuthContext.Provider value={{
      user,
      session,
      loading,
      configured,
      signUp,
      signIn,
      signInWithProvider,
      signOut,
      resetPassword,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export function RequireAuth({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh', color: '#888' }}>
        Loading...
      </div>
    );
  }
  if (!user) {
    window.location.href = '/login';
    return null;
  }
  return children;
}

export default AuthContext;
