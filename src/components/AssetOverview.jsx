import { useState, useEffect } from 'react';
import {
    Globe, Shield, ShieldAlert, Key, Lock, Server,
    AlertTriangle, CheckCircle2, Info, Clock, Wifi,
    Database, FileText, Search, ChevronDown, ChevronRight,
} from 'lucide-react';
import {
    BarChart as ReBarChart, Bar, XAxis, YAxis, Tooltip,
    ResponsiveContainer, Cell, PieChart, Pie, Legend,
} from 'recharts';
import { API_BASE } from '../config';

const cardStyle = {
    padding: '1.5rem',
    background: '#ffffff',
    border: '4px solid #000000',
    borderRadius: '12px',
    boxShadow: '8px 8px 0px #000000',
    position: 'relative',
    overflow: 'hidden',
    color: '#111111',
    marginBottom: '1.5rem',
};

const cardHeader = {
    color: '#111111',
    fontSize: '0.75rem',
    fontFamily: "'Roboto Slab', serif",
    fontWeight: 900,
    marginBottom: '1rem',
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
};

const statBox = {
    padding: '1rem',
    background: '#fceecc',
    border: '3px solid #000000',
    borderRadius: '10px',
    textAlign: 'center',
};

const statValue = {
    fontSize: '2rem',
    fontWeight: 900,
    fontFamily: "'Roboto Slab', serif",
    color: '#111111',
    lineHeight: 1,
};

const statLabel = {
    fontSize: '0.7rem',
    color: '#555555',
    marginTop: '0.25rem',
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
};

const RISK_COLORS = {
    Critical: '#b91c1c',
    High: '#dc2626',
    Medium: '#d97706',
    Low: '#22c55e',
};

const ALERT_STYLES = {
    critical: { bg: '#fef2f2', border: '#dc2626', icon: ShieldAlert, color: '#dc2626' },
    warning: { bg: '#fffbeb', border: '#d97706', icon: AlertTriangle, color: '#d97706' },
    info: { bg: '#f0f9ff', border: '#2563eb', icon: Info, color: '#2563eb' },
};

export default function AssetOverview({ scanId }) {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [inventorySearch, setInventorySearch] = useState('');
    const [inventorySort, setInventorySort] = useState({ key: 'riskLevel', dir: 'desc' });
    const [expandedSections, setExpandedSections] = useState({
        discovery: true, summary: true, risk: true, certs: true,
        ip: true, inventory: true, crypto: true, dns: true, alerts: true,
    });

    const toggleSection = (key) => setExpandedSections(prev => ({ ...prev, [key]: !prev[key] }));

    useEffect(() => {
        const fetchOverview = async () => {
            try {
                const resp = await fetch(`${API_BASE}/api/asset-overview/${scanId}`);
                if (resp.ok) {
                    setData(await resp.json());
                } else {
                    setError('Failed to load asset overview');
                }
            } catch {
                setError('Could not connect to backend');
            } finally {
                setLoading(false);
            }
        };
        fetchOverview();
    }, [scanId]);

    if (loading) {
        return (
            <div style={{ textAlign: 'center', padding: '3rem' }}>
                <Search size={32} style={{ color: '#00C2FF', marginBottom: '1rem' }} />
                <div style={{ fontSize: '0.9rem', color: '#555555' }}>Computing asset overview...</div>
            </div>
        );
    }

    if (error || !data) {
        return (
            <div style={{ textAlign: 'center', padding: '3rem', color: '#dc2626' }}>
                <AlertTriangle size={32} style={{ marginBottom: '1rem' }} />
                <div>{error || 'No data available'}</div>
            </div>
        );
    }

    const { discovery, assetSummary, typeDistribution, riskDistribution, highRiskPercentage,
        certExpiryTimeline, ipBreakdown, assetInventory, cryptoOverview, cryptoDetails,
        dnsRecords, alerts } = data;

    // Filtered & sorted inventory
    const riskOrder = { Critical: 0, High: 1, Medium: 2, Low: 3 };
    const filteredInventory = (assetInventory || [])
        .filter(a => !inventorySearch ||
            a.name?.toLowerCase().includes(inventorySearch.toLowerCase()) ||
            a.type?.toLowerCase().includes(inventorySearch.toLowerCase()))
        .sort((a, b) => {
            const key = inventorySort.key;
            const dir = inventorySort.dir === 'asc' ? 1 : -1;
            if (key === 'riskLevel') {
                return ((riskOrder[a.riskLevel] ?? 4) - (riskOrder[b.riskLevel] ?? 4)) * dir;
            }
            return String(a[key] || '').localeCompare(String(b[key] || '')) * dir;
        });

    const SectionHeader = ({ title, sectionKey, icon: Icon }) => (
        <button onClick={() => toggleSection(sectionKey)} style={{
            width: '100%', background: 'none', border: 'none', cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: '0.5rem',
            padding: 0, marginBottom: expandedSections[sectionKey] ? '1rem' : 0,
        }}>
            {Icon && <Icon size={14} color="#111111" />}
            <span style={cardHeader}>{title}</span>
            <span style={{ marginLeft: 'auto' }}>
                {expandedSections[sectionKey]
                    ? <ChevronDown size={16} color="#777" />
                    : <ChevronRight size={16} color="#777" />}
            </span>
        </button>
    );

    return (
        <div>
            {/* ── Asset Discovery ── */}
            <div style={cardStyle}>
                <SectionHeader title="Asset Discovery" sectionKey="discovery" icon={Search} />
                {expandedSections.discovery && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem' }}>
                        {[
                            { label: 'Domains', value: discovery.domains, icon: Globe },
                            { label: 'SSL Certificates', value: discovery.sslCertificates, icon: Lock },
                            { label: 'IP Addresses', value: discovery.ipAddresses, icon: Server },
                            { label: 'Software Components', value: discovery.softwareComponents, icon: Database },
                        ].map(item => (
                            <div key={item.label} style={statBox}>
                                <item.icon size={20} color="#111111" style={{ marginBottom: '0.5rem' }} />
                                <div style={statValue}>{item.value}</div>
                                <div style={statLabel}>{item.label}</div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* ── Overall Asset Summary ── */}
            <div style={cardStyle}>
                <SectionHeader title="Overall Asset Summary" sectionKey="summary" icon={Shield} />
                {expandedSections.summary && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
                        {[
                            { label: 'Total Assets', value: assetSummary.totalAssets, color: '#111111' },
                            { label: 'Public Web Apps', value: assetSummary.publicWebApps, color: '#2563eb' },
                            { label: 'APIs', value: assetSummary.apis, color: '#7c3aed' },
                            { label: 'Servers', value: assetSummary.servers, color: '#0d9488' },
                            { label: 'VPN Endpoints', value: assetSummary.vpnEndpoints, color: '#ea580c' },
                            { label: 'Expiring Certificates', value: assetSummary.expiringCertificates, color: '#d97706' },
                            { label: 'High-Risk Assets', value: assetSummary.highRiskAssets, color: '#dc2626' },
                            { label: 'Legacy Endpoints', value: assetSummary.legacyEndpoints, color: '#6b7280' },
                            { label: 'Internal Endpoints', value: assetSummary.internalEndpoints, color: '#059669' },
                        ].map(item => (
                            <div key={item.label} style={{
                                ...statBox,
                                borderColor: item.value > 0 && item.color === '#dc2626' ? '#dc2626' : '#000000',
                            }}>
                                <div style={{ ...statValue, fontSize: '1.5rem', color: item.color }}>{item.value}</div>
                                <div style={statLabel}>{item.label}</div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* ── Risk & Distribution ── */}
            <div style={cardStyle}>
                <SectionHeader title="Risk & Distribution" sectionKey="risk" icon={ShieldAlert} />
                {expandedSections.risk && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
                        {/* Asset Type Distribution */}
                        <div>
                            <div style={{ ...cardHeader, fontSize: '0.65rem', marginBottom: '0.75rem' }}>Asset Type Distribution</div>
                            <ResponsiveContainer width="100%" height={220}>
                                <ReBarChart data={typeDistribution} layout="vertical">
                                    <XAxis type="number" stroke="#777" fontSize={11} />
                                    <YAxis dataKey="name" type="category" stroke="#777" fontSize={10} width={110} />
                                    <Tooltip contentStyle={{ background: '#fceecc', border: '3px solid #000', borderRadius: '8px', boxShadow: '4px 4px 0 #000' }} />
                                    <Bar dataKey="value" fill="#0d9488" radius={[0, 4, 4, 0]} />
                                </ReBarChart>
                            </ResponsiveContainer>
                        </div>

                        {/* Risk Distribution */}
                        <div>
                            <div style={{ ...cardHeader, fontSize: '0.65rem', marginBottom: '0.75rem' }}>Asset Risk Distribution</div>
                            <ResponsiveContainer width="100%" height={220}>
                                <PieChart>
                                    <Pie
                                        data={riskDistribution.filter(r => r.value > 0)}
                                        cx="50%" cy="50%"
                                        innerRadius={50} outerRadius={80}
                                        paddingAngle={3}
                                        dataKey="value"
                                        label={({ name, value }) => `${name}: ${value}`}
                                    >
                                        {riskDistribution.filter(r => r.value > 0).map((entry, i) => (
                                            <Cell key={i} fill={entry.color} stroke="#000" strokeWidth={2} />
                                        ))}
                                    </Pie>
                                    <Tooltip />
                                    <Legend />
                                </PieChart>
                            </ResponsiveContainer>
                            <div style={{
                                textAlign: 'center', marginTop: '0.5rem',
                                padding: '0.5rem', background: highRiskPercentage > 10 ? '#fef2f2' : '#f0fdf4',
                                border: `2px solid ${highRiskPercentage > 10 ? '#dc2626' : '#22c55e'}`,
                                borderRadius: '8px',
                            }}>
                                <span style={{ fontWeight: 900, fontSize: '1.25rem', color: highRiskPercentage > 10 ? '#dc2626' : '#22c55e' }}>
                                    {highRiskPercentage}%
                                </span>
                                <span style={{ fontSize: '0.75rem', color: '#555', marginLeft: '0.5rem' }}>High Risk Assets</span>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* ── Certificate Expiry Timeline ── */}
            <div style={cardStyle}>
                <SectionHeader title="Certificate Expiry Timeline" sectionKey="certs" icon={Clock} />
                {expandedSections.certs && (
                    <ResponsiveContainer width="100%" height={200}>
                        <ReBarChart data={certExpiryTimeline}>
                            <XAxis dataKey="range" stroke="#777" fontSize={11} />
                            <YAxis stroke="#777" fontSize={11} />
                            <Tooltip contentStyle={{ background: '#fceecc', border: '3px solid #000', borderRadius: '8px', boxShadow: '4px 4px 0 #000' }} />
                            <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                                {certExpiryTimeline.map((entry, i) => (
                                    <Cell key={i} fill={
                                        entry.range.startsWith('0') ? '#dc2626' :
                                        entry.range.startsWith('30') ? '#d97706' :
                                        entry.range.startsWith('60') ? '#2563eb' : '#22c55e'
                                    } />
                                ))}
                            </Bar>
                        </ReBarChart>
                    </ResponsiveContainer>
                )}
            </div>

            {/* ── IP Version Breakdown ── */}
            <div style={cardStyle}>
                <SectionHeader title="IP Version Breakdown" sectionKey="ip" icon={Wifi} />
                {expandedSections.ip && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '2rem' }}>
                        <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
                                <div style={{ ...statBox, flex: 1 }}>
                                    <div style={{ ...statValue, fontSize: '1.5rem', color: '#2563eb' }}>{ipBreakdown.ipv4}%</div>
                                    <div style={statLabel}>IPv4 ({ipBreakdown.ipv4Count})</div>
                                </div>
                                <div style={{ ...statBox, flex: 1 }}>
                                    <div style={{ ...statValue, fontSize: '1.5rem', color: '#7c3aed' }}>{ipBreakdown.ipv6}%</div>
                                    <div style={statLabel}>IPv6 ({ipBreakdown.ipv6Count})</div>
                                </div>
                            </div>
                            {/* Progress bar */}
                            <div style={{ height: '24px', background: '#e5e7eb', borderRadius: '12px', border: '2px solid #000', overflow: 'hidden', display: 'flex' }}>
                                <div style={{ width: `${ipBreakdown.ipv4}%`, background: '#2563eb', transition: 'width 0.5s' }} />
                                <div style={{ width: `${ipBreakdown.ipv6}%`, background: '#7c3aed', transition: 'width 0.5s' }} />
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.25rem' }}>
                                <span style={{ fontSize: '0.7rem', color: '#2563eb', fontWeight: 700 }}>IPv4</span>
                                <span style={{ fontSize: '0.7rem', color: '#7c3aed', fontWeight: 700 }}>IPv6</span>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* ── Asset Inventory Table ── */}
            <div style={cardStyle}>
                <SectionHeader title="Asset Inventory" sectionKey="inventory" icon={FileText} />
                {expandedSections.inventory && (
                    <>
                        <div style={{ marginBottom: '1rem' }}>
                            <input
                                type="text"
                                placeholder="Search assets..."
                                value={inventorySearch}
                                onChange={e => setInventorySearch(e.target.value)}
                                style={{
                                    width: '100%', padding: '0.625rem 1rem',
                                    border: '3px solid #000', borderRadius: '8px',
                                    fontSize: '0.85rem', background: '#fceecc',
                                    fontFamily: 'var(--font-mono)',
                                }}
                            />
                        </div>
                        <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                                <thead>
                                    <tr style={{ borderBottom: '3px solid #000' }}>
                                        {['Asset Name', 'Type', 'Owner', 'Risk Level', 'Cert Status', 'Key Length', 'Last Scan'].map(col => {
                                            const key = col.replace(/\s+/g, '').charAt(0).toLowerCase() + col.replace(/\s+/g, '').slice(1);
                                            const sortKey = col === 'Asset Name' ? 'name' : col === 'Risk Level' ? 'riskLevel' : col === 'Cert Status' ? 'certStatus' : col === 'Key Length' ? 'keyLength' : col === 'Last Scan' ? 'lastScan' : col.toLowerCase();
                                            return (
                                                <th key={col}
                                                    onClick={() => setInventorySort(prev => ({
                                                        key: sortKey,
                                                        dir: prev.key === sortKey && prev.dir === 'asc' ? 'desc' : 'asc',
                                                    }))}
                                                    style={{
                                                        textAlign: 'left', padding: '0.5rem',
                                                        fontFamily: "'Roboto Slab', serif", fontWeight: 900,
                                                        fontSize: '0.7rem', textTransform: 'uppercase',
                                                        letterSpacing: '0.04em', cursor: 'pointer',
                                                        color: inventorySort.key === sortKey ? '#111' : '#555',
                                                    }}>
                                                    {col} {inventorySort.key === sortKey && (inventorySort.dir === 'asc' ? '↑' : '↓')}
                                                </th>
                                            );
                                        })}
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredInventory.map((asset, i) => (
                                        <tr key={i} style={{ borderBottom: '1px solid #e5e7eb' }}>
                                            <td style={{ padding: '0.5rem', fontWeight: 600 }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                    <Globe size={12} color="#555" />
                                                    {asset.name}
                                                </div>
                                            </td>
                                            <td style={{ padding: '0.5rem' }}>
                                                <span style={{
                                                    padding: '2px 8px', borderRadius: '6px', fontSize: '0.72rem',
                                                    background: '#f3f4f6', border: '1px solid #d1d5db', fontWeight: 600,
                                                }}>{asset.type}</span>
                                            </td>
                                            <td style={{ padding: '0.5rem', color: '#555' }}>{asset.owner}</td>
                                            <td style={{ padding: '0.5rem' }}>
                                                <span style={{
                                                    padding: '2px 10px', borderRadius: '6px', fontSize: '0.72rem',
                                                    fontWeight: 700, color: '#fff',
                                                    background: RISK_COLORS[asset.riskLevel] || '#6b7280',
                                                    border: '2px solid #000',
                                                }}>{asset.riskLevel}</span>
                                            </td>
                                            <td style={{ padding: '0.5rem' }}>
                                                <span style={{
                                                    display: 'inline-flex', alignItems: 'center', gap: '0.25rem',
                                                    color: asset.certStatus === 'Valid' ? '#22c55e' : '#d97706',
                                                    fontWeight: 600, fontSize: '0.75rem',
                                                }}>
                                                    {asset.certStatus === 'Valid'
                                                        ? <CheckCircle2 size={12} />
                                                        : <AlertTriangle size={12} />}
                                                    {asset.certStatus}
                                                </span>
                                            </td>
                                            <td style={{ padding: '0.5rem', fontFamily: 'var(--font-mono)', fontSize: '0.75rem' }}>{asset.keyLength}</td>
                                            <td style={{ padding: '0.5rem', color: '#555', fontSize: '0.72rem' }}>
                                                {asset.lastScan ? new Date(asset.lastScan).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'N/A'}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <div style={{ marginTop: '0.5rem', fontSize: '0.72rem', color: '#777' }}>
                            Showing {filteredInventory.length} of {assetInventory.length} assets
                        </div>
                    </>
                )}
            </div>

            {/* ── Crypto & Security Overview ── */}
            <div style={cardStyle}>
                <SectionHeader title="Crypto & Security Overview" sectionKey="crypto" icon={Key} />
                {expandedSections.crypto && (
                    <>
                        {/* Primary crypto info */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.75rem', marginBottom: '1.5rem' }}>
                            {[
                                { label: 'Key Algorithm', value: cryptoOverview.primaryAlgorithm },
                                { label: 'Key Length', value: cryptoOverview.primaryKeyLength },
                                { label: 'TLS Version', value: cryptoOverview.tlsVersion },
                                { label: 'Cipher Suite', value: (cryptoOverview.cipherSuite || '').split('_').slice(0, 3).join('_') },
                            ].map(item => (
                                <div key={item.label} style={statBox}>
                                    <div style={{ ...statValue, fontSize: '1rem', wordBreak: 'break-all' }}>{item.value}</div>
                                    <div style={statLabel}>{item.label}</div>
                                </div>
                            ))}
                        </div>

                        {/* TLS Distribution */}
                        {cryptoOverview.tlsDistribution && (
                            <div style={{ marginBottom: '1.5rem' }}>
                                <div style={{ ...cardHeader, fontSize: '0.65rem' }}>TLS Version Distribution</div>
                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                    {Object.entries(cryptoOverview.tlsDistribution).map(([ver, pct]) => (
                                        <div key={ver} style={{
                                            flex: Math.max(pct, 5), padding: '0.5rem',
                                            background: ver === 'tls13' ? '#22c55e' : ver === 'tls12' ? '#d97706' : '#dc2626',
                                            borderRadius: '6px', textAlign: 'center', color: '#fff',
                                            fontWeight: 700, fontSize: '0.75rem', border: '2px solid #000',
                                            minWidth: pct > 0 ? '60px' : '0', display: pct > 0 ? 'block' : 'none',
                                        }}>
                                            {ver.replace('tls', 'TLS ')} — {pct}%
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Per-domain crypto details table */}
                        {cryptoDetails && cryptoDetails.length > 0 && (
                            <div style={{ overflowX: 'auto' }}>
                                <div style={{ ...cardHeader, fontSize: '0.65rem' }}>Per-Domain Crypto Details</div>
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                                    <thead>
                                        <tr style={{ borderBottom: '3px solid #000' }}>
                                            {['Domain', 'Key Length', 'Cipher Suite', 'TLS Version', 'Certificate Authority'].map(col => (
                                                <th key={col} style={{
                                                    textAlign: 'left', padding: '0.5rem',
                                                    fontFamily: "'Roboto Slab', serif", fontWeight: 900,
                                                    fontSize: '0.7rem', textTransform: 'uppercase',
                                                }}>{col}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {cryptoDetails.map((cd, i) => (
                                            <tr key={i} style={{ borderBottom: '1px solid #e5e7eb' }}>
                                                <td style={{ padding: '0.5rem', fontWeight: 600 }}>{cd.domain}</td>
                                                <td style={{ padding: '0.5rem', fontFamily: 'var(--font-mono)' }}>{cd.keyLength}</td>
                                                <td style={{ padding: '0.5rem', fontFamily: 'var(--font-mono)', fontSize: '0.72rem', wordBreak: 'break-all' }}>{cd.cipherSuite}</td>
                                                <td style={{ padding: '0.5rem' }}>
                                                    <span style={{
                                                        padding: '2px 8px', borderRadius: '6px', fontSize: '0.72rem',
                                                        fontWeight: 700, border: '2px solid #000',
                                                        background: cd.tlsVersion?.includes('1.3') ? '#dcfce7' : cd.tlsVersion?.includes('1.2') ? '#fef9c3' : '#fef2f2',
                                                        color: cd.tlsVersion?.includes('1.3') ? '#166534' : cd.tlsVersion?.includes('1.2') ? '#854d0e' : '#991b1b',
                                                    }}>{cd.tlsVersion}</span>
                                                </td>
                                                <td style={{ padding: '0.5rem', color: '#555' }}>{cd.certificateAuthority}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* ── DNS / Nameserver Records ── */}
            <div style={cardStyle}>
                <SectionHeader title="DNS / Nameserver Records" sectionKey="dns" icon={Globe} />
                {expandedSections.dns && (
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                            <thead>
                                <tr style={{ borderBottom: '3px solid #000' }}>
                                    {['Hostname', 'Type', 'IP Address', 'TTL'].map(col => (
                                        <th key={col} style={{
                                            textAlign: 'left', padding: '0.5rem',
                                            fontFamily: "'Roboto Slab', serif", fontWeight: 900,
                                            fontSize: '0.7rem', textTransform: 'uppercase',
                                        }}>{col}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {dnsRecords.map((rec, i) => (
                                    <tr key={i} style={{ borderBottom: '1px solid #e5e7eb' }}>
                                        <td style={{ padding: '0.5rem', fontWeight: 600 }}>{rec.hostname}</td>
                                        <td style={{ padding: '0.5rem' }}>
                                            <span style={{
                                                padding: '2px 8px', borderRadius: '6px', fontSize: '0.72rem',
                                                fontWeight: 700, background: '#f3f4f6', border: '1px solid #d1d5db',
                                            }}>{rec.type}</span>
                                        </td>
                                        <td style={{ padding: '0.5rem', fontFamily: 'var(--font-mono)', fontSize: '0.75rem' }}>{rec.ipAddress}</td>
                                        <td style={{ padding: '0.5rem', fontFamily: 'var(--font-mono)', fontSize: '0.75rem' }}>{rec.ttl}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* ── Alerts / Findings ── */}
            <div style={cardStyle}>
                <SectionHeader title="Alerts / Findings" sectionKey="alerts" icon={AlertTriangle} />
                {expandedSections.alerts && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {alerts.map((alert, i) => {
                            const style = ALERT_STYLES[alert.type] || ALERT_STYLES.info;
                            const AlertIcon = style.icon;
                            return (
                                <div key={i} style={{
                                    display: 'flex', alignItems: 'center', gap: '0.75rem',
                                    padding: '0.75rem 1rem',
                                    background: style.bg, border: `2px solid ${style.border}`,
                                    borderRadius: '8px',
                                }}>
                                    <AlertIcon size={16} color={style.color} />
                                    <span style={{ flex: 1, fontSize: '0.82rem', color: '#111', fontWeight: 500 }}>
                                        {alert.message}
                                    </span>
                                    <span style={{ fontSize: '0.7rem', color: '#777', whiteSpace: 'nowrap' }}>
                                        {alert.timestamp ? new Date(alert.timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : ''}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
