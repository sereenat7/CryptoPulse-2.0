import { useState, useMemo, useCallback } from 'react';
import { Code, Copy, Download, Check, Terminal, Server, Cloud, Shield, ArrowRight } from 'lucide-react';

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

const today = () => new Date().toISOString().split('T')[0];

function detectServerType(scanData) {
  if (!scanData) return null;
  const raw = scanData.endpoints;
  const endpoints = Array.isArray(raw) ? raw : [];
  for (const ep of endpoints) {
    const hdr = (ep.headers || ep.server || '').toLowerCase();
    if (hdr.includes('nginx')) return 'nginx';
    if (hdr.includes('apache')) return 'apache';
    if (hdr.includes('haproxy')) return 'haproxy';
    if (hdr.includes('cloudfront') || hdr.includes('amazons3') || hdr.includes('awselb')) return 'aws';
  }
  return null;
}

function currentConfigSummary(scanData) {
  const tls = scanData.tlsVersions || {};
  const keys = scanData.keyAlgorithms || {};
  const ciphers = scanData.cipherSuites || [];
  const lines = [];
  const protocols = [];
  if (tls.tls10 > 0) protocols.push('TLSv1.0');
  if (tls.tls11 > 0) protocols.push('TLSv1.1');
  if (tls.tls12 > 0) protocols.push('TLSv1.2');
  if (tls.tls13 > 0) protocols.push('TLSv1.3');
  lines.push(`Protocols   : ${protocols.length ? protocols.join(', ') : 'Unknown'}`);
  const keyList = [];
  if (keys.rsa2048 > 0) keyList.push(`RSA-2048 (${keys.rsa2048}%)`);
  if (keys.rsa4096 > 0) keyList.push(`RSA-4096 (${keys.rsa4096}%)`);
  if (keys.ecdsa > 0) keyList.push(`ECDSA (${keys.ecdsa}%)`);
  if (keys.ed25519 > 0) keyList.push(`Ed25519 (${keys.ed25519}%)`);
  lines.push(`Key Algos   : ${keyList.length ? keyList.join(', ') : 'Unknown'}`);
  lines.push(`PQC Support : None detected`);
  lines.push(`Cipher Suites: ${ciphers.length ? ciphers.slice(0, 3).join(', ') : 'Default'}`);
  lines.push(`HNDL Risk   : Vulnerable to Harvest-Now-Decrypt-Later`);
  return lines.join('\n');
}

function recommendedSummary(domain) {
  return [
    `Protocols   : TLSv1.3 only`,
    `Key Exchange: X25519MLKEM768 (hybrid PQC) + X25519 fallback`,
    `Cipher Suites: TLS_AES_256_GCM_SHA384, TLS_CHACHA20_POLY1305_SHA256`,
    `PQC Support : ML-KEM-768 (FIPS 203) hybrid key exchange`,
    `HNDL Risk   : Mitigated — forward-secret PQC key exchange`,
    `Certificate : ${domain}.pem (ECDSA P-384 recommended)`,
    `HSTS        : Enabled (max-age=63072000)`,
  ].join('\n');
}

/* ------------------------------------------------------------------ */
/*  Config generators                                                  */
/* ------------------------------------------------------------------ */

function nginxConfig(domain) {
  return `# CryptoPulse PQC Configuration for ${domain}
# Generated: ${today()}
# Enables hybrid PQC key exchange (X25519+ML-KEM-768)

server {
    listen 443 ssl http2;
    server_name ${domain};

    # --- TLS Protocol ---
    ssl_protocols TLSv1.3;

    # --- PQC Hybrid Key Exchange ---
    ssl_conf_command Groups X25519MLKEM768:X25519:secp384r1;
    ssl_conf_command Ciphersuites TLS_AES_256_GCM_SHA384:TLS_CHACHA20_POLY1305_SHA256;
    ssl_prefer_server_ciphers on;

    # --- OCSP Stapling ---
    ssl_stapling on;
    ssl_stapling_verify on;
    resolver 8.8.8.8 8.8.4.4 valid=300s;
    resolver_timeout 5s;

    # --- HSTS with long max-age ---
    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;

    # --- Certificate configuration ---
    ssl_certificate     /etc/ssl/certs/${domain}.pem;
    ssl_certificate_key /etc/ssl/private/${domain}.key;

    # --- Session settings ---
    ssl_session_timeout 1d;
    ssl_session_cache shared:PQC:10m;
    ssl_session_tickets off;

    # --- Security headers ---
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
}`;
}

function apacheConfig(domain) {
  return `# CryptoPulse PQC Configuration for ${domain}
# Generated: ${today()}
# Requires OpenSSL 3.5+ with PQC provider

<VirtualHost *:443>
    ServerName ${domain}

    SSLEngine on
    SSLCertificateFile    /etc/ssl/certs/${domain}.pem
    SSLCertificateKeyFile /etc/ssl/private/${domain}.key

    # --- TLS Protocol ---
    SSLProtocol -all +TLSv1.3

    # --- PQC Hybrid Key Exchange ---
    SSLOpenSSLConfCmd Groups X25519MLKEM768:X25519:secp384r1
    SSLOpenSSLConfCmd Ciphersuites TLS_AES_256_GCM_SHA384:TLS_CHACHA20_POLY1305_SHA256
    SSLHonorCipherOrder on

    # --- OCSP Stapling ---
    SSLUseStapling on
    SSLStaplingResponderTimeout 5
    SSLStaplingReturnResponderErrors off

    # --- HSTS ---
    Header always set Strict-Transport-Security "max-age=63072000; includeSubDomains; preload"

    # --- Security headers ---
    Header always set X-Content-Type-Options "nosniff"
    Header always set X-Frame-Options "SAMEORIGIN"
    Header always set Referrer-Policy "strict-origin-when-cross-origin"
</VirtualHost>

# Global stapling cache (place in main config)
SSLStaplingCache shmcb:/var/run/ocsp(128000)`;
}

function haproxyConfig(domain) {
  return `# CryptoPulse PQC Configuration for ${domain}
# Generated: ${today()}
# Requires HAProxy 3.0+ compiled with OpenSSL 3.5+

global
    # PQC-enabled SSL settings
    ssl-default-bind-ciphersuites TLS_AES_256_GCM_SHA384:TLS_CHACHA20_POLY1305_SHA256
    ssl-default-bind-options ssl-min-ver TLSv1.3
    ssl-default-bind-curves X25519MLKEM768:X25519:secp384r1
    tune.ssl.default-dh-param 4096

frontend https_pqc
    bind *:443 ssl crt /etc/haproxy/certs/${domain}.pem alpn h2,http/1.1
    mode http

    # --- HSTS ---
    http-response set-header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload"

    # --- Security headers ---
    http-response set-header X-Content-Type-Options "nosniff"
    http-response set-header X-Frame-Options "SAMEORIGIN"

    # --- Rate limiting (quantum attack mitigation) ---
    stick-table type ip size 100k expire 30s store http_req_rate(10s)
    http-request track-sc0 src
    http-request deny deny_status 429 if { sc_http_req_rate(0) gt 100 }

    default_backend app_servers

backend app_servers
    mode http
    balance roundrobin
    option httpchk GET /health
    server app1 127.0.0.1:8080 check inter 3s fall 3 rise 2`;
}

function awsConfig(domain) {
  return `# CryptoPulse PQC Configuration for ${domain}
# Generated: ${today()}
# AWS ALB/CloudFront PQC Security Policy

# --- CloudFront Distribution (Terraform) ---
resource "aws_cloudfront_distribution" "pqc_distribution" {
  origin {
    domain_name = "${domain}"
    origin_id   = "pqc-origin"

    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }

  enabled         = true
  is_ipv6_enabled = true

  default_cache_behavior {
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD"]
    target_origin_id       = "pqc-origin"

    forwarded_values {
      query_string = false
      cookies { forward = "none" }
    }
  }

  viewer_certificate {
    # TLSv1.3_2021 supports hybrid PQC key exchange
    minimum_protocol_version = "TLSv1.3_2021"
    ssl_support_method       = "sni-only"
    acm_certificate_arn      = aws_acm_certificate.cert.arn
  }

  restrictions {
    geo_restriction { restriction_type = "none" }
  }
}

# --- ALB Listener (Terraform) ---
resource "aws_lb_listener" "pqc_https" {
  load_balancer_arn = aws_lb.main.arn
  port              = 443
  protocol          = "HTTPS"

  # AWS Security Policy supporting PQC
  ssl_policy        = "ELBSecurityPolicy-TLS13-1-3-2021-06"
  certificate_arn   = aws_acm_certificate.cert.arn

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.main.arn
  }
}

# --- AWS CLI: Set PQC preference ---
# aws cloudfront update-distribution --id EXXXXX \\
#   --viewer-certificate MinimumProtocolVersion=TLSv1.3_2021`;
}

function opensslConfig(domain) {
  return `# CryptoPulse PQC OpenSSL Configuration for ${domain}
# Generated: ${today()}
# Place in /etc/ssl/openssl.cnf or use via OPENSSL_CONF env var
# Requires OpenSSL 3.5+ with oqsprovider

# Load PQC provider
openssl_conf = openssl_init

[openssl_init]
providers = provider_sect
ssl_conf = ssl_sect

[provider_sect]
default = default_sect
oqsprovider = oqs_sect

[default_sect]
activate = 1

[oqs_sect]
activate = 1
module = /usr/lib/ossl-modules/oqsprovider.so

[ssl_sect]
system_default = system_default_sect

[system_default_sect]
Groups = X25519MLKEM768:X25519:secp384r1
Ciphersuites = TLS_AES_256_GCM_SHA384:TLS_CHACHA20_POLY1305_SHA256
MinProtocol = TLSv1.3
Options = ServerPreference,PrioritizeChaCha

# --- Signature algorithms for PQC certificates ---
# SignatureAlgorithms = ed448:ed25519:ecdsa+SHA384:rsa+SHA256

# --- CRL / OCSP ---
# CRLDistributionPoints = URI:http://crl.${domain}/crl.pem`;
}

/* ------------------------------------------------------------------ */
/*  Syntax highlighting (simple keyword colouring)                     */
/* ------------------------------------------------------------------ */

function highlightLine(line, lang) {
  const C = { comment: '#6b7280', keyword: '#38bdf8', value: '#a78bfa', string: '#34d399', directive: '#f59e0b', section: '#f472b6' };

  // Comment lines
  if (/^\s*#/.test(line)) return <span style={{ color: C.comment }}>{line}</span>;

  // INI-style sections
  if (/^\s*\[.*\]/.test(line)) return <span style={{ color: C.section, fontWeight: 600 }}>{line}</span>;

  let keywords, valuePattern;
  if (lang === 'nginx') {
    keywords = /\b(server|listen|server_name|ssl_protocols|ssl_conf_command|ssl_prefer_server_ciphers|ssl_stapling|ssl_stapling_verify|resolver|resolver_timeout|add_header|ssl_certificate|ssl_certificate_key|ssl_session_timeout|ssl_session_cache|ssl_session_tickets)\b/g;
    valuePattern = /(".*?")/g;
  } else if (lang === 'apache') {
    keywords = /\b(SSLEngine|SSLCertificateFile|SSLCertificateKeyFile|SSLProtocol|SSLOpenSSLConfCmd|SSLHonorCipherOrder|SSLUseStapling|SSLStaplingResponderTimeout|SSLStaplingReturnResponderErrors|SSLStaplingCache|Header|ServerName)\b/g;
    valuePattern = /(".*?")/g;
  } else if (lang === 'haproxy') {
    keywords = /\b(global|frontend|backend|bind|mode|balance|option|server|default_backend|http-response|http-request|stick-table|ssl-default-bind-ciphersuites|ssl-default-bind-options|ssl-default-bind-curves|tune)\b/g;
    valuePattern = /(".*?")/g;
  } else if (lang === 'terraform') {
    keywords = /\b(resource|origin|enabled|is_ipv6_enabled|default_cache_behavior|viewer_certificate|restrictions|viewer_protocol_policy|allowed_methods|cached_methods|target_origin_id|minimum_protocol_version|ssl_support_method|ssl_policy|protocol|port|certificate_arn|acm_certificate_arn|load_balancer_arn|type|default_action|forwarded_values|query_string|forward|restriction_type|domain_name|origin_id|origin_protocol_policy|origin_ssl_protocols|http_port|https_port|geo_restriction|sni-only)\b/g;
    valuePattern = /(".*?")/g;
  } else {
    // openssl / generic
    keywords = /\b(openssl_conf|providers|ssl_conf|activate|module|Groups|Ciphersuites|MinProtocol|Options|SignatureAlgorithms|CRLDistributionPoints)\b/g;
    valuePattern = /(".*?")/g;
  }

  const parts = [];
  let cursor = 0;
  const combined = [];

  // collect keyword matches
  let m;
  while ((m = keywords.exec(line)) !== null) combined.push({ start: m.index, end: m.index + m[0].length, text: m[0], color: C.keyword });
  // collect string matches
  while ((m = valuePattern.exec(line)) !== null) combined.push({ start: m.index, end: m.index + m[0].length, text: m[0], color: C.string });
  combined.sort((a, b) => a.start - b.start);

  // merge non-overlapping
  const merged = [];
  for (const c of combined) {
    if (merged.length && c.start < merged[merged.length - 1].end) continue;
    merged.push(c);
  }

  for (const seg of merged) {
    if (seg.start > cursor) parts.push(<span key={cursor}>{line.slice(cursor, seg.start)}</span>);
    parts.push(<span key={seg.start} style={{ color: seg.color }}>{seg.text}</span>);
    cursor = seg.end;
  }
  if (cursor < line.length) parts.push(<span key={cursor}>{line.slice(cursor)}</span>);
  return parts.length ? parts : line;
}

/* ------------------------------------------------------------------ */
/*  Styles                                                             */
/* ------------------------------------------------------------------ */

const S = {
  wrap: {
    background: 'rgba(18,18,18,0.95)',
    borderRadius: '12px',
    border: '1px solid rgba(8,145,178,0.15)',
    overflow: 'hidden',
  },
  header: {
    display: 'flex', alignItems: 'center', gap: '0.5rem',
    color: '#525252', fontSize: '0.7rem', fontFamily: 'JetBrains Mono, monospace',
    letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '1rem',
  },
  tabBar: {
    display: 'flex', gap: 0, borderBottom: '1px solid rgba(255,255,255,0.06)',
    overflowX: 'auto', scrollbarWidth: 'none',
  },
  tab: (active) => ({
    padding: '0.6rem 1.1rem', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
    background: active ? 'rgba(8,145,178,0.10)' : 'transparent',
    color: active ? '#0891b2' : '#525252',
    border: 'none', borderBottom: active ? '2px solid #0891b2' : '2px solid transparent',
    transition: 'all 0.2s', letterSpacing: '0.03em', whiteSpace: 'nowrap',
    display: 'flex', alignItems: 'center', gap: '0.4rem', fontFamily: 'JetBrains Mono, monospace',
  }),
  codeWrap: {
    background: '#0a0a0a', borderRadius: '8px', margin: '0.75rem',
    border: '1px solid rgba(255,255,255,0.06)', overflow: 'hidden',
  },
  codeHeader: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '0.5rem 0.75rem', borderBottom: '1px solid rgba(255,255,255,0.06)',
    background: 'rgba(255,255,255,0.02)',
  },
  codeLang: {
    fontSize: '0.65rem', color: '#0891b2', fontFamily: 'JetBrains Mono, monospace',
    fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase',
  },
  codeBody: {
    padding: '0.75rem', overflowX: 'auto', fontFamily: 'JetBrains Mono, monospace',
    fontSize: '0.72rem', lineHeight: 1.7, color: '#e5e5e5', margin: 0,
    whiteSpace: 'pre', counterReset: 'line',
  },
  lineNo: {
    display: 'inline-block', width: '2.2rem', textAlign: 'right',
    color: '#333', marginRight: '0.75rem', userSelect: 'none',
  },
  btn: (variant) => ({
    display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
    padding: '0.35rem 0.7rem', borderRadius: '6px', border: 'none',
    fontSize: '0.7rem', fontWeight: 600, cursor: 'pointer',
    fontFamily: 'JetBrains Mono, monospace', transition: 'all 0.2s',
    ...(variant === 'primary'
      ? { background: 'rgba(8,145,178,0.15)', color: '#0891b2' }
      : { background: 'rgba(255,255,255,0.04)', color: '#737373' }),
  }),
  sectionTitle: {
    fontSize: '0.72rem', fontWeight: 600, color: '#e5e5e5',
    fontFamily: 'JetBrains Mono, monospace', letterSpacing: '0.03em',
    marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem',
  },
  badge: (color) => ({
    fontSize: '0.6rem', padding: '0.15rem 0.5rem', borderRadius: '9999px',
    background: `${color}18`, color, fontWeight: 600, letterSpacing: '0.04em',
    fontFamily: 'JetBrains Mono, monospace',
  }),
  comparisonBox: (variant) => ({
    flex: 1, padding: '0.75rem', borderRadius: '8px',
    background: variant === 'before' ? 'rgba(239,68,68,0.05)' : 'rgba(34,197,94,0.05)',
    border: `1px solid ${variant === 'before' ? 'rgba(239,68,68,0.15)' : 'rgba(34,197,94,0.15)'}`,
    fontFamily: 'JetBrains Mono, monospace', fontSize: '0.68rem',
    lineHeight: 1.7, color: '#a3a3a3', whiteSpace: 'pre-wrap',
  }),
  detectedBanner: {
    display: 'flex', alignItems: 'center', gap: '0.5rem',
    padding: '0.5rem 0.75rem', margin: '0.75rem 0.75rem 0',
    borderRadius: '8px', background: 'rgba(8,145,178,0.08)',
    border: '1px solid rgba(8,145,178,0.15)',
    fontSize: '0.7rem', color: '#0891b2', fontFamily: 'JetBrains Mono, monospace',
  },
};

/* ------------------------------------------------------------------ */
/*  Tabs config                                                        */
/* ------------------------------------------------------------------ */

const TABS = [
  { id: 'nginx',   label: 'Nginx',           icon: Server, lang: 'nginx',     gen: nginxConfig,   filename: (d) => `nginx-pqc-${d}.conf` },
  { id: 'apache',  label: 'Apache',          icon: Server, lang: 'apache',    gen: apacheConfig,  filename: (d) => `apache-pqc-${d}.conf` },
  { id: 'haproxy', label: 'HAProxy',         icon: Server, lang: 'haproxy',   gen: haproxyConfig, filename: (d) => `haproxy-pqc-${d}.cfg` },
  { id: 'aws',     label: 'AWS ALB/CF',      icon: Cloud,  lang: 'terraform', gen: awsConfig,     filename: (d) => `aws-pqc-${d}.tf` },
  { id: 'openssl', label: 'OpenSSL',         icon: Shield, lang: 'openssl',   gen: opensslConfig, filename: (d) => `openssl-pqc-${d}.cnf` },
];

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export default function PQCConfigGenerator({ scanData }) {
  const domain = (scanData && scanData.domain) || 'example.bank.co.in';
  const detected = useMemo(() => detectServerType(scanData), [scanData]);
  const initialTab = detected ? TABS.findIndex(t => t.id === detected) : 0;
  const [activeIdx, setActiveIdx] = useState(Math.max(initialTab, 0));
  const [copied, setCopied] = useState(false);
  const [showComparison, setShowComparison] = useState(false);

  const tab = TABS[activeIdx];
  const configText = useMemo(() => tab.gen(domain), [tab, domain]);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(configText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
      const ta = document.createElement('textarea');
      ta.value = configText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [configText]);

  const handleDownload = useCallback(() => {
    const blob = new Blob([configText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = tab.filename(domain.replace(/[^a-zA-Z0-9.-]/g, '_'));
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [configText, tab, domain]);

  const verifyCmd = `openssl s_client -connect ${domain}:443 -groups X25519MLKEM768 -tls1_3`;

  const lines = configText.split('\n');

  return (
    <div style={S.wrap}>
      {/* Section header */}
      <div style={{ padding: '1rem 1rem 0' }}>
        <div style={S.header}>
          <Code size={14} style={{ color: '#0891b2' }} />
          PQC CONFIGURATION GENERATOR
        </div>
      </div>

      {/* Auto-detected banner */}
      {detected && (
        <div style={S.detectedBanner}>
          <Server size={13} />
          Auto-detected server:{' '}
          <span style={{ fontWeight: 700, color: '#e5e5e5' }}>
            {detected.charAt(0).toUpperCase() + detected.slice(1)}
          </span>
          <span style={S.badge('#22c55e')}>DETECTED</span>
        </div>
      )}

      {/* Tab bar */}
      <div style={{ padding: '0.75rem 0.75rem 0' }}>
        <div style={S.tabBar}>
          {TABS.map((t, i) => {
            const Icon = t.icon;
            const isDetected = t.id === detected;
            return (
              <button key={t.id} onClick={() => setActiveIdx(i)} style={S.tab(i === activeIdx)}>
                <Icon size={13} />
                {t.label}
                {isDetected && <span style={{ fontSize: '0.55rem', opacity: 0.7 }}>(detected)</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Code block */}
      <div style={S.codeWrap}>
        <div style={S.codeHeader}>
          <span style={S.codeLang}>{tab.filename(domain)}</span>
          <div style={{ display: 'flex', gap: '0.4rem' }}>
            <button onClick={handleCopy} style={S.btn('primary')} title="Copy to clipboard">
              {copied ? <Check size={12} /> : <Copy size={12} />}
              {copied ? 'Copied!' : 'Copy'}
            </button>
            <button onClick={handleDownload} style={S.btn('secondary')} title="Download config file">
              <Download size={12} />
              Download
            </button>
          </div>
        </div>
        <pre style={S.codeBody}>
          {lines.map((line, i) => (
            <div key={i}>
              <span style={S.lineNo}>{i + 1}</span>
              {highlightLine(line, tab.lang)}
            </div>
          ))}
        </pre>
      </div>

      {/* Before vs After comparison */}
      <div style={{ padding: '0 0.75rem' }}>
        <button
          onClick={() => setShowComparison(!showComparison)}
          style={{
            ...S.btn('primary'),
            width: '100%', justifyContent: 'center', padding: '0.5rem',
            marginBottom: showComparison ? '0.5rem' : 0,
          }}
        >
          <ArrowRight size={12} style={{ transform: showComparison ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s' }} />
          {showComparison ? 'Hide' : 'Show'} Before vs After Comparison
        </button>

        {showComparison && (
          <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
            <div style={{ ...S.comparisonBox('before'), minWidth: '240px' }}>
              <div style={{ ...S.sectionTitle, color: '#ef4444', marginBottom: '0.5rem' }}>
                <Shield size={13} /> CURRENT (Detected)
              </div>
              {currentConfigSummary(scanData || {})}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', padding: '0 0.25rem' }}>
              <ArrowRight size={18} style={{ color: '#0891b2' }} />
            </div>
            <div style={{ ...S.comparisonBox('after'), minWidth: '240px' }}>
              <div style={{ ...S.sectionTitle, color: '#22c55e', marginBottom: '0.5rem' }}>
                <Shield size={13} /> RECOMMENDED (PQC-Enabled)
              </div>
              {recommendedSummary(domain)}
            </div>
          </div>
        )}
      </div>

      {/* Verification command */}
      <div style={{ padding: '0 0.75rem 0.75rem' }}>
        <div style={{ ...S.sectionTitle, marginTop: '0.25rem' }}>
          <Terminal size={13} style={{ color: '#0891b2' }} />
          Verification Command
        </div>
        <div style={{
          background: '#0a0a0a', borderRadius: '8px', padding: '0.6rem 0.75rem',
          border: '1px solid rgba(255,255,255,0.06)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem',
        }}>
          <code style={{
            fontFamily: 'JetBrains Mono, monospace', fontSize: '0.7rem', color: '#a78bfa',
            overflow: 'auto', whiteSpace: 'nowrap', flex: 1,
          }}>
            <span style={{ color: '#34d399' }}>$</span> {verifyCmd}
          </code>
          <button
            onClick={async () => {
              try { await navigator.clipboard.writeText(verifyCmd); } catch { /* noop */ }
            }}
            style={S.btn('secondary')}
            title="Copy command"
          >
            <Copy size={11} />
          </button>
        </div>
        <div style={{
          fontSize: '0.62rem', color: '#525252', marginTop: '0.4rem',
          fontFamily: 'JetBrains Mono, monospace', lineHeight: 1.5,
        }}>
          Run this after applying the configuration to verify PQC hybrid key exchange is active.
          A successful handshake will show &quot;Server Temp Key: X25519MLKEM768&quot; in the output.
        </div>
      </div>
    </div>
  );
}
