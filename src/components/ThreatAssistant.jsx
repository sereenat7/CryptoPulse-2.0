import { useState, useEffect, useRef, useCallback } from 'react';
import { MessageSquare, Send, X, Zap, Shield, FileText, Scale, ChevronDown, Terminal, AlertTriangle } from 'lucide-react';
import { API_BASE } from '../config';

// Simple markdown to HTML converter
function markdownToHtml(markdown) {
  if (!markdown) return '';

  let html = markdown
    // Code blocks
    .replace(/```([\s\S]*?)```/g, '<pre style="background:#f5f5f5;padding:10px;border-radius:4px;overflow-x:auto;font-size:0.75rem;margin:8px 0"><code>$1</code></pre>')
    // Inline code
    .replace(/`([^`]+)`/g, '<code style="background:#f0f0f0;padding:2px 6px;border-radius:3px;font-family:monospace;font-size:0.85em">$1</code>')
    // Headers
    .replace(/^### (.*?)$/gm, '<h4 style="margin:8px 0 4px;font-weight:700;font-size:0.95em">$1</h4>')
    .replace(/^## (.*?)$/gm, '<h3 style="margin:10px 0 6px;font-weight:700;font-size:1.05em">$1</h3>')
    .replace(/^# (.*?)$/gm, '<h2 style="margin:12px 0 8px;font-weight:700;font-size:1.15em">$1</h2>')
    // Bold
    .replace(/\*\*(.*?)\*\*/g, '<strong style="font-weight:700;color:#000">$1</strong>')
    // Italic
    .replace(/\*(.*?)\*/g, '<em style="font-style:italic">$1</em>')
    // Links
    .replace(/\[(.*?)\]\((.*?)\)/g, '<a href="$2" style="color:#0066ff;text-decoration:underline;cursor:pointer" target="_blank" rel="noopener">$1</a>')
    // Lists - unordered
    .replace(/^\* (.*?)$/gm, '<li style="margin-left:20px;margin-bottom:4px">$1</li>')
    .replace(/(<li.*?<\/li>)/s, '<ul style="list-style:none;padding:0;margin:8px 0">$1</ul>')
    // Line breaks within text
    .replace(/\n/g, '<br/>');

  return html;
}

export default function ThreatAssistant({ scanId, scanData }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(scrollToBottom, [messages]);

  const sendQuery = useCallback(async (text) => {
    if (!text.trim()) return;
    const userMsg = { role: 'user', content: text };
    setMessages(prev => {
      const updated = [...prev, userMsg];
      // Send request with conversation history for multi-turn RAG context
      const history = updated
        .filter(m => !m.followups || m.role === 'user')
        .map(m => ({ role: m.role, content: m.content }));

      (async () => {
        try {
          const resp = await fetch(`${API_BASE}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: text,
              scan_id: scanId,
              history: history.slice(0, -1), // exclude current message (sent separately)
            }),
          });
          const data = await resp.json();
          const assistantMsg = { role: 'assistant', content: data.response || 'No response received.' };
          if (data.followups && data.followups.length > 0) {
            assistantMsg.followups = data.followups;
          }
          setMessages(prev2 => [...prev2, assistantMsg]);
        } catch {
          setMessages(prev2 => [...prev2, { role: 'assistant', content: 'Could not connect to the backend. Make sure it is running on port 8000.' }]);
        } finally {
          setLoading(false);
        }
      })();

      return updated;
    });
    setLoading(true);
  }, [scanId]);

  // Ingest scan data into chatbot backend when scan completes
  const bankQms = scanData?.bankQms;
  useEffect(() => {
    if (scanId && bankQms !== undefined) {
      // Ensure backend has the scan data loaded for RAG
      fetch(`${API_BASE}/api/chat/ingest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scan_id: scanId }),
      }).catch(() => {}); // best-effort
    }
  }, [scanId, bankQms]);

  // Auto-open and analyze when scan data arrives
  useEffect(() => {
    if (bankQms !== undefined && messages.length === 0) {
      setIsOpen(true);
      sendQuery('Analyze these scan results and highlight critical findings');
    }
  }, [bankQms, messages.length, sendQuery]);

  const handleSend = () => {
    if (!input.trim() || loading) return;
    const text = input;
    setInput('');
    sendQuery(text);
  };

  const quickActions = [
    { label: 'Executive Summary', icon: <FileText size={13} />, query: 'Generate executive summary for board meeting' },
    { label: 'RBI Compliance', icon: <Scale size={13} />, query: 'What are RBI requirements for quantum security?' },
    { label: 'HNDL Attack', icon: <Shield size={13} />, query: 'Explain HNDL attack and its impact on our data' },
    { label: 'Migration Plan', icon: <Zap size={13} />, query: 'Show migration roadmap for PQC upgrade' },
    { label: 'Root Cause', icon: <AlertTriangle size={13} />, query: 'Analyze root causes of our quantum vulnerabilities and explain why each crypto weakness exists' },
    { label: 'Attack Simulation', icon: <Terminal size={13} />, query: 'Simulate a quantum attack on our infrastructure — show timeline, Shor\'s Algorithm impact, and financial exposure in crore' },
  ];

  const criticalCount = (scanData?.deprecatedFeatures?.length || 0) +
    (scanData?.vendors?.filter(v => v.tier === 'critical')?.length || 0);

  return (
    <>
      {/* Floating button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        style={{
          position: 'fixed', bottom: '24px', right: '24px', zIndex: 1000,
          width: '56px', height: '56px', borderRadius: '50%',
          background: 'linear-gradient(135deg, #00b4ff, #0066ff)',
          border: 'none', cursor: 'pointer', display: 'flex',
          alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 4px 20px rgba(0,180,255,0.4)',
          transition: 'transform 0.2s',
        }}
        onMouseOver={e => e.currentTarget.style.transform = 'scale(1.1)'}
        onMouseOut={e => e.currentTarget.style.transform = 'scale(1)'}
      >
        {isOpen ? <X size={24} color="white" /> : <MessageSquare size={24} color="white" />}
        {criticalCount > 0 && !isOpen && (
          <span style={{
            position: 'absolute', top: '-4px', right: '-4px',
            background: '#ef4444', color: 'white', fontSize: '11px', fontWeight: 700,
            width: '22px', height: '22px', borderRadius: '50%',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>{criticalCount}</span>
        )}
      </button>

      {/* Chat panel */}
      {isOpen && (
        <div style={{
          position: 'fixed', bottom: '90px', right: '24px', zIndex: 999,
          width: '420px', maxHeight: '600px',
          background: '#FFFFFF',
          border: '1px solid rgba(0,0,0,0.15)',
          borderRadius: '16px',
          display: 'flex', flexDirection: 'column',
          boxShadow: '0 8px 40px rgba(0,0,0,0.1)',
          overflow: 'hidden',
        }}>
          {/* Header */}
          <div style={{
            padding: '12px 16px',
            background: '#ffffff',
            borderBottom: '1px solid rgba(0,0,0,0.08)',
            display: 'flex', alignItems: 'center', gap: '10px',
          }}>
            <div style={{
              width: '34px', height: '34px', borderRadius: '8px',
              background: 'linear-gradient(135deg, #0055cc, #00b4ff)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0,
            }}>
              <Zap size={15} color="white" />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#111111', lineHeight: 1.2 }}>
                Quantum Threat Assistant
              </div>
              <div style={{ fontSize: '0.67rem', color: '#888', fontFamily: 'var(--font-mono)', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#22c55e', display: 'inline-block', flexShrink: 0 }} />
                Ollama (Local) · AI Security Analyst
              </div>
            </div>
            <button onClick={() => setIsOpen(false)}
              style={{ background: 'none', border: '1px solid rgba(0,0,0,0.1)', cursor: 'pointer', padding: '4px', borderRadius: '6px', color: '#888', display: 'flex', alignItems: 'center', transition: 'all 0.15s' }}
              onMouseOver={e => { e.currentTarget.style.background = '#f0f0f0'; }}
              onMouseOut={e => { e.currentTarget.style.background = 'none'; }}
            >
              <ChevronDown size={16} />
            </button>
          </div>

          {/* Messages */}
          <div style={{
            flex: 1, overflowY: 'auto', padding: '12px 14px',
            maxHeight: '380px', minHeight: '200px',
          }}>
            {messages.length === 0 && (
              <div style={{ textAlign: 'center', padding: '2rem 1rem', color: '#888888' }}>
                <Zap size={32} style={{ opacity: 0.4, marginBottom: '8px' }} />
                <div style={{ fontSize: '0.85rem' }}>Ask me about your scan results, quantum threats, or regulatory compliance.</div>
              </div>
            )}
            {messages.map((msg, i) => (
              <div key={i}>
                <div style={{
                  marginBottom: msg.followups ? '6px' : '12px',
                  display: 'flex',
                  justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start',
                }}>
                  <div style={{
                    maxWidth: '85%',
                    padding: '10px 14px',
                    borderRadius: msg.role === 'user' ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                    background: msg.role === 'user'
                      ? 'linear-gradient(135deg, #0066ff, #00b4ff)'
                      : '#fffef0',
                    border: msg.role === 'user' ? 'none' : '1px solid rgba(255,200,0,0.2)',
                    color: msg.role === 'user' ? '#ffffff' : '#111111',
                    fontSize: '0.82rem',
                    lineHeight: 1.6,
                  }}>
                    {msg.role === 'user' ? (
                      msg.content
                    ) : (
                      <div dangerouslySetInnerHTML={{ __html: markdownToHtml(msg.content) }} />
                    )}
                  </div>
                </div>
                {/* Follow-up suggestions */}
                {msg.followups && msg.followups.length > 0 && (
                  <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', marginBottom: '12px', paddingLeft: '4px' }}>
                    {msg.followups.map((fu, j) => (
                      <button key={j}
                        onClick={() => { setInput(''); sendQuery(fu); }}
                        disabled={loading}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: '3px',
                          padding: '4px 10px', fontSize: '0.68rem',
                          background: '#f0f7ff',
                          border: '1px solid rgba(0,100,255,0.15)',
                          borderRadius: '16px', cursor: 'pointer',
                          color: '#0066ff',
                          transition: 'all 0.2s',
                        }}
                        onMouseOver={e => { e.currentTarget.style.background = '#e0efff'; }}
                        onMouseOut={e => { e.currentTarget.style.background = '#f0f7ff'; }}
                      >
                        → {fu}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div style={{ display: 'flex', gap: '6px', padding: '8px 0' }}>
                {[0, 1, 2].map(i => (
                  <div key={i} style={{
                    width: '8px', height: '8px', borderRadius: '50%',
                    background: 'var(--accent-cyan, #00b4ff)', opacity: 0.6,
                    animation: `pulse 1.2s ease-in-out ${i * 0.2}s infinite`,
                  }} />
                ))}
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick actions */}
          <div style={{
            padding: '8px 14px',
            borderTop: '1px solid rgba(0,0,0,0.1)',
            display: 'flex', gap: '6px', flexWrap: 'wrap',
          }}>
            {quickActions.map((action, i) => (
              <button key={i}
                onClick={() => { setInput(''); sendQuery(action.query); }}
                disabled={loading}
                style={{
                  display: 'flex', alignItems: 'center', gap: '4px',
                  padding: '5px 10px', fontSize: '0.7rem',
                  background: '#fffef0',
                  border: '1px solid rgba(255,200,0,0.2)',
                  borderRadius: '20px', cursor: 'pointer',
                  color: '#b8860b',
                  transition: 'all 0.2s',
                }}
                onMouseOver={e => { e.currentTarget.style.background = '#fffdf5'; }}
                onMouseOut={e => { e.currentTarget.style.background = '#fffef0'; }}
              >
                {action.icon} {action.label}
              </button>
            ))}
          </div>

          {/* Input */}
          <div style={{
            padding: '10px 14px',
            borderTop: '1px solid rgba(0,0,0,0.1)',
            display: 'flex', gap: '8px',
          }}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder="Ask about threats, compliance..."
              disabled={loading}
              style={{
                flex: 1, padding: '10px 14px',
                background: '#f5f5f5',
                border: '1px solid rgba(0,0,0,0.15)',
                borderRadius: '10px', fontSize: '0.85rem',
                color: '#111111', outline: 'none',
              }}
            />
            <button onClick={handleSend} disabled={loading || !input.trim()}
              style={{
                width: '40px', height: '40px', borderRadius: '10px',
                background: input.trim() ? 'linear-gradient(135deg, #00b4ff, #0066ff)' : '#f0f0f0',
                border: 'none', cursor: input.trim() ? 'pointer' : 'default',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
              <Send size={16} color={input.trim() ? 'white' : '#888888'} />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
