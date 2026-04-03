import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Settings as SettingsIcon, Ticket, MessageSquare, Bot, CheckCircle2, AlertTriangle, Info, Monitor, Database, Key, Network } from 'lucide-react';
import { API_BASE } from '../config';

export default function Settings() {
  const [settings, setSettings] = useState({
    jira_url: '',
    jira_api_token: '',
    jira_project_key: '',
    jira_assignee: '',
    jira_priority: 'P1',
    slack_webhook_url: '',
    slack_channel_scan: '#security-ops',
    slack_channel_alerts: '#security-alerts',
    slack_channel_digest: '#ciso-digest',
    teams_webhook_url: '',
    siem_type: 'splunk',
    siem_endpoint: '',
    siem_token: '',
    llm_provider: 'ollama',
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
      } catch { /* ignore */ }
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
    } catch {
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
          text: 'CryptoPulse Slack integration test — connection successful!'
        }),
      });
      setTestResults(prev => ({
        ...prev,
        slack: response.ok ? 'Success — check your Slack channel' : `Failed (status ${response.status})`,
      }));
    } catch (err) {
      setTestResults(prev => ({ ...prev, slack: `Error: ${err.message}` }));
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
      <h1 className="glow-hover" style={{ fontSize: '1.75rem', fontWeight: 700, marginBottom: '0.5rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <SettingsIcon size={22} color="var(--text-muted)" /> Settings & Integrations
      </h1>
      <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>
        Connect external tools to automate your quantum security workflow.
      </p>

      {/* JIRA */}
      <div className="card-hover" style={{ background: 'var(--bg-surface)', border: '2px solid var(--accent-cyan)', borderRadius: '12px', padding: '1.5rem', marginBottom: '1.5rem', transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
          <Ticket size={20} color="var(--accent-cyan)" />
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Jira Integration</h2>
        </div>
        <p style={descStyle}>
          Auto-create Jira tickets when critical findings are detected. Tickets include full findings, 
          regulatory citations, CBOM references, and recommended actions. Tickets auto-close when findings resolve.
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
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem', marginBottom: '0rem' }}>
          <div>
            <label style={labelStyle}>Project Key</label>
            <input type="text" placeholder="CP-SECURITY" value={settings.jira_project_key}
              onChange={e => setSettings(s => ({ ...s, jira_project_key: e.target.value }))} style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Default Assignee</label>
            <input type="text" placeholder="Security Team" value={settings.jira_assignee}
              onChange={e => setSettings(s => ({ ...s, jira_assignee: e.target.value }))} style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Default Priority</label>
            <select value={settings.jira_priority} onChange={e => setSettings(s => ({ ...s, jira_priority: e.target.value }))}
              style={{ ...inputStyle, fontFamily: 'inherit' }}>
              <option value="P1">P1 — Critical</option>
              <option value="P2">P2 — High</option>
              <option value="P3">P3 — Medium</option>
              <option value="P4">P4 — Low</option>
            </select>
          </div>
        </div>
      </div>

      {/* SLACK */}
      <div className="cyber-hover" style={{ background: 'var(--bg-surface)', border: '2px solid rgba(0, 255, 148, 0.3)', borderRadius: '12px', padding: '1.5rem', marginBottom: '1.5rem', transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
          <MessageSquare size={20} color="#00ff94" />
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Slack Integration</h2>
        </div>
        <p style={descStyle}>
          Three distinct alert types, each routable to a different Slack channel.
        </p>

        <div style={{ marginBottom: '1rem' }}>
          <label style={labelStyle}>Webhook URL</label>
          <input type="url" placeholder="https://hooks.slack.com/services/T.../B.../..." value={settings.slack_webhook_url}
            onChange={e => setSettings(s => ({ ...s, slack_webhook_url: e.target.value }))} style={inputStyle} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', padding: '0.75rem 1rem', background: 'var(--bg-main)', borderRadius: '8px' }}>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Scan complete</span>
            <input type="text" placeholder="#security-ops" value={settings.slack_channel_scan}
              onChange={e => setSettings(s => ({ ...s, slack_channel_scan: e.target.value }))}
              style={{ ...inputStyle, width: '180px', fontSize: '0.8rem', padding: '0.5rem 0.75rem' }} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', padding: '0.75rem 1rem', background: 'var(--bg-main)', borderRadius: '8px' }}>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Score drops 10+ points</span>
            <input type="text" placeholder="#security-alerts" value={settings.slack_channel_alerts}
              onChange={e => setSettings(s => ({ ...s, slack_channel_alerts: e.target.value }))}
              style={{ ...inputStyle, width: '180px', fontSize: '0.8rem', padding: '0.5rem 0.75rem' }} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', padding: '0.75rem 1rem', background: 'var(--bg-main)', borderRadius: '8px' }}>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Weekly digest</span>
            <input type="text" placeholder="#ciso-digest" value={settings.slack_channel_digest}
              onChange={e => setSettings(s => ({ ...s, slack_channel_digest: e.target.value }))}
              style={{ ...inputStyle, width: '180px', fontSize: '0.8rem', padding: '0.5rem 0.75rem' }} />
          </div>
        </div>

        <button className="btn-secondary cyber-btn pulse-hover" onClick={testSlack}
          style={{ padding: '0.5rem 1rem', background: 'rgba(0, 255, 148, 0.15)', border: '2px solid rgba(0, 255, 148, 0.4)', borderRadius: '6px', color: '#00ff94', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600, transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)' }}>
          Test Connection
        </button>
        {testResults.slack && (
          <span style={{ marginLeft: '1rem', color: testResults.slack.includes('Success') ? '#00ff94' : '#f59e0b', fontSize: '0.85rem' }}>
            {testResults.slack}
          </span>
        )}
      </div>

      {/* Microsoft Teams */}
      <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
          <Monitor size={20} color="#5b5fc7" />
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Microsoft Teams</h2>
        </div>
        <p style={descStyle}>
          Send scan notifications and score alerts to a Teams channel via incoming webhook.
        </p>
        <div>
          <label style={labelStyle}>Teams Webhook URL</label>
          <input type="url" placeholder="https://outlook.office.com/webhook/..." value={settings.teams_webhook_url}
            onChange={e => setSettings(s => ({ ...s, teams_webhook_url: e.target.value }))} style={inputStyle} />
        </div>
      </div>

      {/* SIEM */}
      <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
          <Database size={20} color="#f59e0b" />
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>SIEM Integration</h2>
        </div>
        <p style={descStyle}>
          Stream CBOM data and findings to your SIEM for correlation with existing security events.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '1rem', marginBottom: '1rem' }}>
          <div>
            <label style={labelStyle}>Platform</label>
            <select value={settings.siem_type} onChange={e => setSettings(s => ({ ...s, siem_type: e.target.value }))}
              style={{ ...inputStyle, fontFamily: 'inherit' }}>
              <option value="splunk">Splunk</option>
              <option value="qradar">IBM QRadar</option>
              <option value="sentinel">Microsoft Sentinel</option>
              <option value="elastic">Elastic SIEM</option>
            </select>
          </div>
          <div>
            <label style={labelStyle}>HEC / API Endpoint</label>
            <input type="url" placeholder="https://splunk.example.com:8088/services/collector" value={settings.siem_endpoint}
              onChange={e => setSettings(s => ({ ...s, siem_endpoint: e.target.value }))} style={inputStyle} />
          </div>
        </div>
        <div>
          <label style={labelStyle}>Auth Token</label>
          <input type="password" placeholder="SIEM authentication token" value={settings.siem_token}
            onChange={e => setSettings(s => ({ ...s, siem_token: e.target.value }))} style={inputStyle} />
        </div>
      </div>

      {/* LLM — Offline Mode */}
      <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
          <Bot size={20} color="#a78bfa" />
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>LLM Integration (Offline)</h2>
        </div>
        <p style={descStyle}>
          Uses local Ollama instance for AI-generated migration roadmaps and executive briefs. No data leaves the network.
        </p>

        <div style={{ marginBottom: '1rem' }}>
          <label style={labelStyle}>Provider</label>
          <select value={settings.llm_provider} onChange={e => setSettings(s => ({ ...s, llm_provider: e.target.value }))}
            style={{ ...inputStyle, fontFamily: 'inherit' }}>
            <option value="ollama">Ollama (Local LLM)</option>
          </select>
          <p style={{ fontSize: '0.75rem', color: '#888', marginTop: 4 }}>
            Ollama runs locally — configure via OLLAMA_BASE_URL environment variable. No external API keys required.
          </p>
        </div>
      </div>

      {/* Asset Inventory */}
      <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
          <Database size={20} color="#22c55e" />
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Asset Inventory</h2>
        </div>
        <p style={descStyle}>
          Internal asset inventory replaces external OSINT (Shodan, Censys, URLScan). Maintain JSON config files for your infrastructure.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <div style={{ padding: '0.75rem 1rem', background: 'var(--bg-main)', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>config/asset_inventory.json</span>
            <span style={{ fontSize: '0.75rem', color: '#22c55e' }}>Assets, vendors, services</span>
          </div>
          <div style={{ padding: '0.75rem 1rem', background: 'var(--bg-main)', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>config/cert_inventory.json</span>
            <span style={{ fontSize: '0.75rem', color: '#22c55e' }}>PKI certificates</span>
          </div>
          <div style={{ padding: '0.75rem 1rem', background: 'var(--bg-main)', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>config/internal_subdomains.json</span>
            <span style={{ fontSize: '0.75rem', color: '#22c55e' }}>DNS zone records</span>
          </div>
        </div>
        <p style={{ fontSize: '0.75rem', color: '#888', marginTop: '0.75rem' }}>
          Update these files from your CMDB, DNS zone exports, or IT asset management system.
        </p>
      </div>

      {/* Internal System Connectors */}
      <div style={{ background: 'var(--bg-surface)', border: '2px solid rgba(168, 85, 247, 0.3)', borderRadius: '12px', padding: '1.5rem', marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
          <Network size={20} color="#a855f7" />
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Internal System Connectors</h2>
        </div>
        <p style={descStyle}>
          Connect to internal bank systems for comprehensive asset discovery. Each connector supports
          live API mode or offline JSON export mode. Configure in <code>config/connectors.yaml</code>.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem' }}>
          {[
            { name: 'CMDB', desc: 'ServiceNow / BMC Remedy', icon: '🗄️', color: '#3b82f6' },
            { name: 'DNS Zone', desc: 'AXFR / Infoblox', icon: '🌐', color: '#06b6d4' },
            { name: 'API Gateway', desc: 'Kong / F5 / Apigee', icon: '🔌', color: '#8b5cf6' },
            { name: 'Load Balancer', desc: 'F5 / HAProxy / Nginx', icon: '⚖️', color: '#f59e0b' },
            { name: 'Firewall', desc: 'Palo Alto / Fortinet / Cisco', icon: '🛡️', color: '#ef4444' },
            { name: 'PKI / Certs', desc: 'Vault / AD CS / EJBCA', icon: '🔐', color: '#22c55e' },
            { name: 'SIEM', desc: 'Splunk / Elastic / QRadar', icon: '📊', color: '#f97316' },
            { name: 'Kubernetes', desc: 'K8s / OpenShift / Rancher', icon: '☸️', color: '#326ce5' },
          ].map((c, i) => (
            <div key={i} style={{
              padding: '0.75rem 1rem', background: 'var(--bg-main)', borderRadius: '8px',
              display: 'flex', alignItems: 'center', gap: '0.75rem',
              border: `1px solid ${c.color}22`,
            }}>
              <span style={{ fontSize: '1.2rem' }}>{c.icon}</span>
              <div style={{ flex: 1 }}>
                <div style={{ color: 'var(--text-primary)', fontSize: '0.85rem', fontWeight: 600 }}>{c.name}</div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>{c.desc}</div>
              </div>
              <span style={{
                padding: '0.15rem 0.5rem', borderRadius: '4px', fontSize: '0.65rem', fontWeight: 600,
                background: 'var(--bg-surface)', color: 'var(--text-muted)', border: '1px solid var(--border-color)',
              }}>
                config/connectors.yaml
              </span>
            </div>
          ))}
        </div>
        <div style={{ marginTop: '0.75rem', padding: '0.75rem 1rem', background: 'rgba(168, 85, 247, 0.05)', borderRadius: '8px', border: '1px solid rgba(168, 85, 247, 0.15)' }}>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', margin: 0 }}>
            Each connector supports <strong>API mode</strong> (live queries to internal systems) and <strong>File mode</strong> (read from exported JSON).
            Set <code>enabled: true</code> in <code>config/connectors.yaml</code> to activate.
            Discovered assets are automatically fed into the scanning pipeline and zone-classified (DMZ / Internal / Management).
          </p>
        </div>
      </div>

      {/* REST API */}
      <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
          <Key size={20} color="var(--accent-cyan)" />
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>REST API</h2>
        </div>
        <p style={descStyle}>
          Full programmatic access to scan results and CBOM data. Available on Professional and Enterprise plans.
        </p>
        <div style={{ padding: '0.75rem 1rem', background: 'var(--bg-main)', borderRadius: '8px', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          API docs available at <span style={{ color: 'var(--accent-cyan)' }}>/api/docs</span> when the backend is running.
        </div>
      </div>

      {/* Save */}
      <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
        <button onClick={handleSave} disabled={saving}
          style={{ padding: '0.75rem 2rem', background: 'var(--accent-cyan)', border: 'none', borderRadius: '8px', color: '#000', fontWeight: 600, cursor: saving ? 'default' : 'pointer', fontSize: '0.95rem', opacity: saving ? 0.7 : 1 }}>
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
        {saved && <span style={{ color: '#00ff94', fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}><CheckCircle2 size={15} /> Settings saved</span>}
        {error && <span style={{ color: '#ef4444', fontSize: '0.9rem' }}>{error}</span>}
      </div>

      <div style={{ marginTop: '2rem', padding: '1rem', background: 'rgba(0, 180, 255, 0.04)', borderRadius: '8px', border: '1px solid var(--border-color)', display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
        <Info size={16} color="var(--accent-cyan)" style={{ flexShrink: 0, marginTop: 2 }} />
        <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', margin: 0 }}>
          When Jira credentials are configured, critical findings auto-create tickets with labels 
          <span style={{ fontFamily: 'var(--font-mono)' }}> quantum-risk, third-party, hndl-critical</span>. 
          Tickets auto-close when findings resolve on rescan. Slack fires distinct messages per event type 
          to the channels configured above.
        </p>
      </div>
    </div>
  );
}
