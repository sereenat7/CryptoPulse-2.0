import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';

const API_BASE = 'http://127.0.0.1:8000';

export default function Settings() {
  const [settings, setSettings] = useState({
    jira_url: '',
    jira_api_token: '',
    jira_project_key: '',
    slack_webhook_url: '',
    llm_provider: 'openai',
    llm_api_key: '',
    urlscan_api_key: '',
    shodan_api_key: '',
    censys_api_id: '',
    censys_api_secret: '',
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);
  const [testResults, setTestResults] = useState({});

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/settings/integrations`);
        if (response.ok) {
          const data = await response.json();
          if (data.settings) {
            setSettings(prev => ({ ...prev, ...data.settings }));
          }
        }
      } catch (err) { /* ignore */ }
    };
    fetchSettings();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/api/settings/integrations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      if (response.ok) {
        setSaved(true);
        setTimeout(() => setSaved(false), 3000);
      } else {
        setError('Failed to save settings');
      }
    } catch (err) {
      setError('Could not connect to backend');
    } finally {
      setSaving(false);
    }
  };

  const testSlack = async () => {
    if (!settings.slack_webhook_url) {
      setTestResults(prev => ({ ...prev, slack: 'No webhook URL configured' }));
      return;
    }
    setTestResults(prev => ({ ...prev, slack: 'Testing...' }));
    try {
      const response = await fetch(settings.slack_webhook_url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: '✅ CryptoPulse Slack integration test — connection successful!'
        }),
      });
      setTestResults(prev => ({
        ...prev,
        slack: response.ok ? '✅ Success — check your Slack channel' : `⚠️ Failed (status ${response.status})`,
      }));
    } catch (err) {
      setTestResults(prev => ({ ...prev, slack: `⚠️ Error: ${err.message}` }));
    }
  };

  const inputStyle = {
    width: '100%', padding: '0.75rem 1rem', background: 'var(--bg-main)', border: '1px solid var(--border-color)',
    borderRadius: '8px', color: 'var(--text-primary)', fontSize: '0.9rem', fontFamily: 'var(--font-mono)',
    boxSizing: 'border-box',
  };

  const labelStyle = {
    display: 'block', color: 'var(--text-primary)', fontSize: '0.9rem', fontWeight: 500, marginBottom: '0.5rem',
  };

  const descStyle = {
    color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '1rem',
  };

  return (
    <div className="container" style={{ padding: '2rem 24px 4rem', maxWidth: '800px' }}>
      <h1 style={{ fontSize: '1.75rem', fontWeight: 700, marginBottom: '0.5rem', color: 'var(--text-primary)' }}>
        ⚙️ Settings & Integrations
      </h1>
      <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>
        Connect external tools to automate your quantum security workflow.
      </p>

      {/* JIRA */}
      <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
          <span style={{ fontSize: '1.5rem' }}>🎫</span>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Jira Integration</h2>
        </div>
        <p style={descStyle}>
          Automatically create Jira tickets for critical findings after each scan.
        </p>

        <div style={{ marginBottom: '1rem' }}>
          <label style={labelStyle}>Jira URL</label>
          <input type="url" placeholder="https://your-org.atlassian.net" value={settings.jira_url}
            onChange={e => setSettings(s => ({ ...s, jira_url: e.target.value }))} style={inputStyle} />
        </div>
        <div style={{ marginBottom: '1rem' }}>
          <label style={labelStyle}>API Token</label>
          <input type="password" placeholder="email@example.com:your-api-token" value={settings.jira_api_token}
            onChange={e => setSettings(s => ({ ...s, jira_api_token: e.target.value }))} style={inputStyle} />
          <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.25rem' }}>
            Format: email:api_token · <a href="https://id.atlassian.com/manage-profile/security/api-tokens" target="_blank" rel="noopener" style={{ color: 'var(--accent-cyan)' }}>Generate token</a>
          </div>
        </div>
        <div>
          <label style={labelStyle}>Project Key</label>
          <input type="text" placeholder="CRYPTO" value={settings.jira_project_key}
            onChange={e => setSettings(s => ({ ...s, jira_project_key: e.target.value }))} style={inputStyle} />
        </div>
      </div>

      {/* SLACK */}
      <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
          <span style={{ fontSize: '1.5rem' }}>💬</span>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Slack Integration</h2>
        </div>
        <p style={descStyle}>
          Send scan summaries to your Slack channel via webhook.
        </p>

        <div style={{ marginBottom: '1rem' }}>
          <label style={labelStyle}>Webhook URL</label>
          <input type="url" placeholder="https://hooks.slack.com/services/T.../B.../..." value={settings.slack_webhook_url}
            onChange={e => setSettings(s => ({ ...s, slack_webhook_url: e.target.value }))} style={inputStyle} />
        </div>
        <button onClick={testSlack}
          style={{ padding: '0.5rem 1rem', background: 'rgba(0, 255, 148, 0.1)', border: '1px solid rgba(0, 255, 148, 0.3)', borderRadius: '6px', color: '#00ff94', cursor: 'pointer', fontSize: '0.85rem' }}>
          Test Connection
        </button>
        {testResults.slack && (
          <span style={{ marginLeft: '1rem', color: testResults.slack.includes('Success') ? '#00ff94' : '#f59e0b', fontSize: '0.85rem' }}>
            {testResults.slack}
          </span>
        )}
      </div>

      {/* LLM */}
      <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
          <span style={{ fontSize: '1.5rem' }}>🤖</span>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>LLM Integration</h2>
        </div>
        <p style={descStyle}>
          Use AI to generate migration roadmaps and executive briefs from scan data. Cost: ~$0.02-0.05 per generation.
        </p>

        <div style={{ marginBottom: '1rem' }}>
          <label style={labelStyle}>Provider</label>
          <select value={settings.llm_provider} onChange={e => setSettings(s => ({ ...s, llm_provider: e.target.value }))}
            style={{ ...inputStyle, fontFamily: 'inherit' }}>
            <option value="openai">OpenAI (GPT-4o)</option>
            <option value="anthropic">Anthropic (Claude Sonnet 4)</option>
          </select>
        </div>
        <div>
          <label style={labelStyle}>API Key</label>
          <input type="password" placeholder={settings.llm_provider === 'openai' ? 'sk-...' : 'sk-ant-...'} value={settings.llm_api_key}
            onChange={e => setSettings(s => ({ ...s, llm_api_key: e.target.value }))} style={inputStyle} />
          <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.25rem' }}>
            Or set {settings.llm_provider === 'openai' ? 'OPENAI_API_KEY' : 'ANTHROPIC_API_KEY'} environment variable
          </div>
        </div>
      </div>

      {/* OSINT APIs */}
      <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
          <span style={{ fontSize: '1.5rem' }}>🔍</span>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>OSINT APIs</h2>
        </div>
        <p style={descStyle}>
          Enrich scan results with intelligence from URLScan.io, Shodan, and Censys. API keys are optional — features activate when keys are provided.
        </p>

        <div style={{ marginBottom: '1rem' }}>
          <label style={labelStyle}>URLScan.io API Key</label>
          <input type="password" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" value={settings.urlscan_api_key}
            onChange={e => setSettings(s => ({ ...s, urlscan_api_key: e.target.value }))} style={inputStyle} />
          <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.25rem' }}>
            Free tier: 100 scans/day · <a href="https://urlscan.io/user/signup" target="_blank" rel="noopener" style={{ color: 'var(--accent-cyan)' }}>Get key</a>
          </div>
        </div>
        <div style={{ marginBottom: '1rem' }}>
          <label style={labelStyle}>Shodan API Key</label>
          <input type="password" placeholder="Your Shodan API key" value={settings.shodan_api_key}
            onChange={e => setSettings(s => ({ ...s, shodan_api_key: e.target.value }))} style={inputStyle} />
          <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.25rem' }}>
            Free tier: 100 queries/month · <a href="https://account.shodan.io/register" target="_blank" rel="noopener" style={{ color: 'var(--accent-cyan)' }}>Get key</a>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div>
            <label style={labelStyle}>Censys API ID</label>
            <input type="text" placeholder="API ID" value={settings.censys_api_id}
              onChange={e => setSettings(s => ({ ...s, censys_api_id: e.target.value }))} style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Censys API Secret</label>
            <input type="password" placeholder="API Secret" value={settings.censys_api_secret}
              onChange={e => setSettings(s => ({ ...s, censys_api_secret: e.target.value }))} style={inputStyle} />
          </div>
        </div>
        <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.5rem' }}>
          Free tier: 250 queries/month · <a href="https://search.censys.io/register" target="_blank" rel="noopener" style={{ color: 'var(--accent-cyan)' }}>Get credentials</a>
        </div>
      </div>

      {/* Save */}
      <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
        <button onClick={handleSave} disabled={saving}
          style={{ padding: '0.75rem 2rem', background: 'var(--accent-cyan)', border: 'none', borderRadius: '8px', color: '#000', fontWeight: 600, cursor: saving ? 'default' : 'pointer', fontSize: '0.95rem', opacity: saving ? 0.7 : 1 }}>
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
        {saved && <span style={{ color: '#00ff94', fontSize: '0.9rem' }}>✅ Settings saved</span>}
        {error && <span style={{ color: '#ef4444', fontSize: '0.9rem' }}>{error}</span>}
      </div>

      <div style={{ marginTop: '2rem', padding: '1rem', background: 'rgba(0, 180, 255, 0.04)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', margin: 0 }}>
          💡 Settings are stored in-memory. For production, set environment variables: OPENAI_API_KEY, ANTHROPIC_API_KEY.
          Jira and Slack will auto-create tickets/notifications when credentials are configured and a scan completes.
        </p>
      </div>
    </div>
  );
}
