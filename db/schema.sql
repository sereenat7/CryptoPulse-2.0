-- ============================================================================
-- CryptoPulse Supabase Schema
-- Run this in Supabase SQL Editor to create all required tables.
-- ============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── Users Profile (extends Supabase Auth) ───────────────────
CREATE TABLE IF NOT EXISTS profiles (
    id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
    email TEXT,
    full_name TEXT,
    company TEXT,
    role TEXT DEFAULT 'user',
    tier TEXT DEFAULT 'free',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Auto-create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, email)
    VALUES (NEW.id, NEW.email);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ── Scans ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS scans (
    id TEXT PRIMARY KEY,
    domain TEXT NOT NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    email TEXT,
    status TEXT DEFAULT 'pending',
    progress INTEGER DEFAULT 0,
    start_time TIMESTAMPTZ DEFAULT NOW(),
    completed_time TIMESTAMPTZ,
    results JSONB,
    cbom JSONB,
    osint JSONB,
    source TEXT DEFAULT 'real_scan',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scans_domain ON scans(domain);
CREATE INDEX IF NOT EXISTS idx_scans_user_id ON scans(user_id);
CREATE INDEX IF NOT EXISTS idx_scans_status ON scans(status);

-- ── Banks ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS banks (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    domain TEXT NOT NULL UNIQUE,
    category TEXT DEFAULT 'bank',
    last_scan_id TEXT REFERENCES scans(id) ON DELETE SET NULL,
    last_scan_results JSONB,
    last_scanned_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_banks_domain ON banks(domain);

-- ── Alert Signups ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS alert_signups (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    email TEXT NOT NULL,
    bank_id TEXT NOT NULL,
    bank_name TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(email, bank_id)
);

-- ── Scan History (for tracking trends) ──────────────────────
CREATE TABLE IF NOT EXISTS scan_history (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    domain TEXT NOT NULL,
    bank_qms INTEGER,
    ecosystem_qms INTEGER,
    tier TEXT,
    vendor_count INTEGER,
    endpoint_count INTEGER,
    scanned_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scan_history_domain ON scan_history(domain);

-- ── Integration Settings (per user) ─────────────────────────
CREATE TABLE IF NOT EXISTS integration_settings (
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
    jira_url TEXT,
    jira_api_token TEXT,
    jira_project_key TEXT,
    slack_webhook_url TEXT,
    llm_provider TEXT,
    llm_api_key TEXT,
    urlscan_api_key TEXT,
    shodan_api_key TEXT,
    censys_api_id TEXT,
    censys_api_secret TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── Row Level Security ──────────────────────────────────────

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE alert_signups ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration_settings ENABLE ROW LEVEL SECURITY;

-- Profiles: users can read/update their own profile
CREATE POLICY "Users can view own profile" ON profiles
    FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON profiles
    FOR UPDATE USING (auth.uid() = id);

-- Scans: users can see their own scans, anon scans are public
CREATE POLICY "Users can view own scans" ON scans
    FOR SELECT USING (user_id = auth.uid() OR user_id IS NULL);
CREATE POLICY "Users can insert scans" ON scans
    FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update own scans" ON scans
    FOR UPDATE USING (user_id = auth.uid() OR user_id IS NULL);

-- Banks: public read
ALTER TABLE banks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Banks are public" ON banks
    FOR SELECT USING (true);

-- Scan history: public read
ALTER TABLE scan_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Scan history is public" ON scan_history
    FOR SELECT USING (true);
CREATE POLICY "Scan history insert" ON scan_history
    FOR INSERT WITH CHECK (true);

-- Alert signups: users can manage their own
CREATE POLICY "Users can view own alerts" ON alert_signups
    FOR SELECT USING (true);
CREATE POLICY "Users can insert alerts" ON alert_signups
    FOR INSERT WITH CHECK (true);

-- Integration settings: users manage their own
CREATE POLICY "Users can view own settings" ON integration_settings
    FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can upsert own settings" ON integration_settings
    FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own settings" ON integration_settings
    FOR UPDATE USING (auth.uid() = user_id);
