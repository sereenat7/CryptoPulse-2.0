/**
 * Local API Client for CryptoPulse — Offline Deployment
 *
 * Replaces Supabase JS SDK with direct FastAPI backend calls.
 * Uses local JWT tokens for authentication.
 */

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';

// ── Token Management ──────────────────────────────────────────

function getToken() {
  return localStorage.getItem('cryptopulse_token');
}

function setToken(token) {
  localStorage.setItem('cryptopulse_token', token);
}

function clearToken() {
  localStorage.removeItem('cryptopulse_token');
  localStorage.removeItem('cryptopulse_user');
}

function getStoredUser() {
  try {
    const raw = localStorage.getItem('cryptopulse_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function setStoredUser(user) {
  localStorage.setItem('cryptopulse_user', JSON.stringify(user));
}

// ── API Fetch Helper ──────────────────────────────────────────

async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: response.statusText }));
    throw new Error(err.detail || `API error: ${response.status}`);
  }

  return response.json();
}

// ── Auth Functions ────────────────────────────────────────────

export async function register(email, password, fullName = '', company = '') {
  const data = await apiFetch('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, full_name: fullName, company }),
  });

  if (data.user?.token) {
    setToken(data.user.token);
    setStoredUser(data.user);
  }

  return data;
}

export async function login(email, password) {
  const data = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

  if (data.user?.token) {
    setToken(data.user.token);
    setStoredUser(data.user);
  }

  return data;
}

export async function logout() {
  clearToken();
}

export async function getMe() {
  return apiFetch('/api/auth/me');
}

export function isAuthenticated() {
  return !!getToken();
}

export function getCurrentUser() {
  return getStoredUser();
}

// ── ML Risk Endpoints ─────────────────────────────────────────

export async function getMLRisk(scanId) {
  return apiFetch(`/api/ml-risk/${scanId}`);
}

export async function getMLModelInfo() {
  return apiFetch('/api/ml-model/info');
}

export async function getMLFeatures(scanId) {
  return apiFetch(`/api/ml-model/features/${scanId}`);
}

// ── Vendor Dependencies ───────────────────────────────────────

export async function getVendorDependencies(scanId) {
  return apiFetch(`/api/inventory/vendors/${scanId}`);
}

export async function getInventoryHealth() {
  return apiFetch('/api/inventory/health');
}

// ── Scan Endpoints ────────────────────────────────────────────

export async function startScan(domain, email = '', scanModules = []) {
  return apiFetch('/api/scan/start', {
    method: 'POST',
    body: JSON.stringify({ domain, email, scan_modules: scanModules }),
  });
}

export async function getScanStatus(scanId) {
  return apiFetch(`/api/scan/${scanId}`);
}

export async function getScanResults(scanId) {
  return apiFetch(`/api/results/${scanId}`);
}

// ── Export defaults ───────────────────────────────────────────

export { getToken, setToken, clearToken, apiFetch, API_BASE };
