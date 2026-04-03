/**
 * Legacy Supabase stub — CryptoPulse Offline Mode
 *
 * Supabase has been replaced with local JWT auth (see src/lib/api.js).
 * This file exists only for backward compatibility.
 */

export const supabase = null;

export function isSupabaseConfigured() {
  return true; // Always "configured" in offline mode (local JWT auth)
}
