/**
 * tierConfig.js — Single source of truth for tier/scoring config.
 * Fetched once from the backend /api/config/tiers endpoint.
 * All pages import from here instead of hardcoding thresholds, colors, labels.
 */

const API_BASE = 'http://127.0.0.1:8000';

// Cache the fetched config
let _cached = null;
let _fetching = null;

// Fallback used ONLY while the backend request is in-flight (first render)
const FALLBACK = {
  tiers: {
    'migration-ready': { minQms: 80, label: 'Migration-Ready', color: '#00ff94', icon: '✅', bg: 'rgba(0,255,148,0.1)' },
    'moderate':        { minQms: 60, label: 'Migration-Possible', color: '#f59e0b', icon: '🟡', bg: 'rgba(245,158,11,0.1)' },
    'challenging':     { minQms: 40, label: 'Migration-Challenging', color: '#f97316', icon: '🟠', bg: 'rgba(249,115,22,0.1)' },
    'at-risk':         { minQms: 20, label: 'Migration-At-Risk', color: '#ef4444', icon: '🔴', bg: 'rgba(239,68,68,0.1)' },
    'critical':        { minQms: 0,  label: 'Critical', color: '#dc2626', icon: '⛔', bg: 'rgba(220,38,38,0.1)' },
  },
  thresholds: { 'migration-ready': 80, 'moderate': 60, 'challenging': 40, 'at-risk': 20, 'critical': 0 },
  statusConfig: {
    CRITICAL: { color: '#dc2626', icon: '⛔' },
    WARNING:  { color: '#f97316', icon: '⚠️' },
    SAFE:     { color: '#00ff94', icon: '✅' },
    UNKNOWN:  { color: '#6b7280', icon: '❓' },
  },
};

/**
 * Fetch tier config from backend. Returns cached result after first call.
 * @returns {Promise<object>}
 */
export async function fetchTierConfig() {
  if (_cached) return _cached;
  if (_fetching) return _fetching;

  _fetching = fetch(`${API_BASE}/api/config/tiers`)
    .then(r => r.ok ? r.json() : Promise.reject(r.status))
    .then(data => { _cached = data; return data; })
    .catch(() => FALLBACK);

  return _fetching;
}

/**
 * Synchronous getter — returns cached config or fallback.
 * Call fetchTierConfig() first in a useEffect to populate cache.
 */
export function getTierConfig() {
  return _cached || FALLBACK;
}

/**
 * Derive tier string from a QMS score using backend thresholds.
 * @param {number|null} qms
 * @returns {string}
 */
export function getTierFromQms(qms) {
  if (qms === null || qms === undefined) return 'pending';
  const cfg = getTierConfig();
  const ordered = ['migration-ready', 'moderate', 'challenging', 'at-risk', 'critical'];
  for (const t of ordered) {
    if (qms >= (cfg.thresholds?.[t] ?? FALLBACK.thresholds[t])) return t;
  }
  return 'critical';
}

/**
 * Get the full tier display object { color, label, icon, bg, ... }
 * @param {string} tier
 */
export function getTierDisplay(tier) {
  const cfg = getTierConfig();
  return cfg.tiers?.[tier] || cfg.tiers?.['critical'] || FALLBACK.tiers['critical'];
}

/**
 * Get color for a QMS score directly.
 */
export function getTierColor(qms) {
  return getTierDisplay(getTierFromQms(qms)).color;
}

/**
 * Get label for a QMS score directly.
 */
export function getTierLabel(qms) {
  return getTierDisplay(getTierFromQms(qms)).label;
}

/**
 * Get status display config (for horizon statuses like CRITICAL/WARNING/SAFE).
 * @param {string} status
 */
export function getStatusDisplay(status) {
  const cfg = getTierConfig();
  return cfg.statusConfig?.[status] || FALLBACK.statusConfig[status] || FALLBACK.statusConfig.UNKNOWN;
}
