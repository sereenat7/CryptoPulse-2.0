# CryptoPulse UI Refactoring Plan

> **Scope**: Layout reorganization only. No feature additions, no backend changes, no data modifications.
> **Target files**: `src/pages/Results.jsx`, `src/pages/Scanning.jsx`, `src/index.css`
> **Constraint**: Preserve ALL existing components, animations, data bindings, and functionality.

---

## 1. Modern UI Style Guide

### 1.1 Color Palette (existing — do not change)

| Token                     | Value                           | Usage                          |
|---------------------------|---------------------------------|--------------------------------|
| `--bg-main`               | `#0a0a0a`                       | Page background                |
| `--bg-surface`            | `rgba(18,18,18,0.95)`          | Card backgrounds               |
| `--bg-elevated`           | `#141414`                       | Raised surfaces                |
| `--text-primary`          | `#e5e5e5`                       | Headings, primary text         |
| `--text-secondary`        | `#a3a3a3`                       | Body text                      |
| `--text-muted`            | `#525252`                       | Labels, captions               |
| `--border-color`          | `rgba(255,255,255,0.08)`       | Card/section borders           |
| `--accent-primary`        | `#0d9488` (teal)               | Primary actions, score bars    |
| `--accent-cyan`           | `#0891b2`                       | Phase icons, highlights        |
| `--accent-security`       | `#d97706` (amber)              | Warning badges                 |
| `--status-ready`          | `#22c55e`                       | Safe / complete states         |
| `--status-warning`        | `#f59e0b`                       | Warning states                 |
| `--status-critical`       | `#dc2626`                       | Critical / danger states       |

### 1.2 Typography (existing — do not change)

| Scale    | Font               | Size      | Weight | Usage                       |
|----------|--------------------|-----------|---------|-----------------------------|
| Display  | `--font-mono`      | 3.5rem    | 700     | QMS score numbers           |
| H1       | `--font-sans`      | 1.25rem   | 600     | Page title                  |
| H2       | `--font-mono`      | 0.7rem    | 700     | Card headers (uppercase)    |
| Body     | `--font-sans`      | 0.85rem   | 400     | Content text                |
| Caption  | `--font-mono`      | 0.65–0.7rem | 400–600 | Labels, badges, metadata  |

### 1.3 Spacing System

| Token       | Value    | Usage                              |
|-------------|----------|------------------------------------|
| `gap-xs`    | 0.25rem  | Inline icon–text gaps              |
| `gap-sm`    | 0.5rem   | Tight element groups               |
| `gap-md`    | 0.75rem  | Grid gaps, card internal spacing   |
| `gap-lg`    | 1.5rem   | Section margins, card padding      |
| `gap-xl`    | 2rem     | Phase divider margins              |
| `gap-xxl`   | 2.5rem   | Top-level section separation       |

### 1.4 Card Design Tokens

```
border-radius: 16px (cards), 12px (nested), 8px (badges/chips), 6px (mini)
padding: 1.5rem (standard card)
background: var(--bg-surface)
border: 1px solid var(--border-color)
transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)
```

### 1.5 Animation Patterns (existing — preserve all)

| Name                  | Type      | Duration | Usage                           |
|-----------------------|-----------|----------|---------------------------------|
| `animate-fade-in`     | opacity   | 0.6s     | Page-level enters               |
| `animate-slide-up`    | translate | 0.5s     | Card enters                     |
| `animate-scale-in`    | scale     | 0.4s     | Score number reveals            |
| `animate-progress-bar`| width     | 1.2s     | QMS progress bars               |
| `pulse`               | opacity   | 2s ∞     | ACTION REQUIRED badge           |
| `pulseGlow`           | box-shadow| 2s ∞     | Scan complete glow              |
| `pipelineIconPulse`   | box-shadow| 2s ∞     | Active pipeline milestone       |
| `glowDot`             | scale/op  | 1.2s ∞   | Pipeline segment leading dot    |
| `spin`                | rotate    | 1s ∞     | Loader spinner                  |

---

## 2. Improved Dashboard Layout

### 2.1 Current Layout Problems (from screenshot analysis)

1. **Extreme vertical scroll**: 11 phases stacked in a single column = 8000+ px scroll
2. **Phase navigator scrolls away**: Once user scrolls past it, navigation is lost
3. **No visual grouping**: CLASSIFY and ANALYZE are logically related but visually separate
4. **KPI bar too small relative to importance**: Key metrics should dominate the viewport
5. **Action buttons in the middle**: Ecosystem Graph / Migration Roadmap / Full CBOM buttons appear mid-page instead of logically grouped
6. **Inconsistent card widths**: Some sections span full width when content doesn't warrant it
7. **Duplicate component**: PQCConfigGenerator renders in both RECOMMEND and REMEDIATE phases

### 2.2 Proposed Layout Structure

```
┌─────────────────────────────────────────────────────────┐
│  STICKY HEADER: Domain · Scan Date · Scan ID · Actions  │
├─────────────────────────────────────────────────────────┤
│  KPI OVERVIEW ROW: 6 metric cards (always visible)       │
├─────────────────────────────────────────────────────────┤
│  TAB BAR: Assessment | Remediation | Intelligence | Gov  │
├─────────────────────────────────────────────────────────┤
│                                                           │
│  ┌─ ACTIVE TAB CONTENT ────────────────────────────────┐ │
│  │                                                      │ │
│  │  [Sub-tab bar: phase1 | phase2 | ...]               │ │
│  │                                                      │ │
│  │  [Phase content: cards, charts, components]          │ │
│  │                                                      │ │
│  └──────────────────────────────────────────────────────┘ │
│                                                           │
│  FLOATING: ThreatAssistant (bottom-right)                │
└─────────────────────────────────────────────────────────┘
```

### 2.3 Width Strategy

| Element              | Width                  | Reason                            |
|----------------------|------------------------|-----------------------------------|
| Page container       | max-width: 1200px      | Current effective width           |
| Full-width cards     | 100%                   | Charts, timelines, trackers       |
| Half-width cards     | 2-column grid          | QMS quadrants, dual panels        |
| Third-width cards    | 3-column grid          | 6-layer scores, stat counters     |
| KPI cards            | auto-fit, minmax(110px)| Responsive 6-col → 3-col → 2-col |

---

## 3. Tab and Sub-Tab Structure

### 3.1 Main Tabs (4 tabs)

```
┌──────────────┬──────────────┬──────────────┬──────────────┐
│  ASSESSMENT  │ REMEDIATION  │ INTELLIGENCE │  GOVERNANCE  │
│  (default)   │              │              │              │
└──────────────┴──────────────┴──────────────┴──────────────┘
```

### 3.2 Sub-Tabs per Main Tab

**Tab 1 — ASSESSMENT**
```
Sub-tabs: [ Classify | Analyze ]

Classify:
  - Executive Verdict panel
  - 4-Quadrant Grid (Bank QMS, Ecosystem QMS, Confidentiality Horizon, Critical Finding)

Analyze:
  - QuantumSimulation
  - Security Analysis Charts (CollapsibleSection)
  - 6-Layer Scoring Breakdown (CollapsibleSection)
  - Endpoint Findings VPN/API (CollapsibleSection)
  - Threat Actor Attribution
  - Scan Confidence
```

**Tab 2 — REMEDIATION**
```
Sub-tabs: [ Recommend | Remediate ]

Recommend:
  - RemediationTimeline
  - PQCConfigGenerator (1st instance)
  - Remediation Tracker Kanban
  - Action Buttons row (Ecosystem Graph, Migration Roadmap, Full CBOM, Board Presentation)

Remediate:
  - PQCConfigGenerator (2nd instance — server configs)
```

**Tab 3 — INTELLIGENCE**
```
Sub-tabs: [ Predict | Simulate | Contagion ]

Predict:
  - QuantumRiskPredictor

Simulate:
  - HNDLSimulator

Contagion:
  - ContagionAnalysis
```

**Tab 4 — GOVERNANCE**
```
Sub-tabs: [ Comply | NQM | Innovate | Certify ]

Comply:
  - ComplianceDashboard

NQM:
  - IndiaNQMTracker

Innovate:
  - EmergingTechDashboard

Certify:
  - CBOMAttestation
  - IntegrationActions
  - Locked Features Teaser
```

### 3.3 Tab State Management

```jsx
const [activeTab, setActiveTab] = useState('assessment');
const [activeSubTab, setActiveSubTab] = useState({
    assessment: 'classify',
    remediation: 'recommend',
    intelligence: 'predict',
    governance: 'comply',
});
```

Tab and sub-tab selection uses React state only — no URL change, no route change. Preserves the single-page `/results/:scanId` route.

---

## 4. Component Hierarchy

```
Results (page)
├── SectionErrorBoundary (wraps every child component)
│
├── [ALWAYS VISIBLE]
│   ├── StickyHeader
│   │   ├── Domain display + scan date + scan ID
│   │   ├── PQC Certificate button
│   │   └── Download Report button
│   ├── KPIOverviewRow
│   │   ├── KPICard (Bank QMS)
│   │   ├── KPICard (Ecosystem QMS)
│   │   ├── KPICard (Endpoints)
│   │   ├── KPICard (Critical Issues)
│   │   ├── KPICard (HNDL Status)
│   │   └── KPICard (Vendors)
│   └── MainTabBar
│       ├── TabButton (Assessment)
│       ├── TabButton (Remediation)
│       ├── TabButton (Intelligence)
│       └── TabButton (Governance)
│
├── [TAB: ASSESSMENT]
│   ├── SubTabBar [Classify | Analyze]
│   │
│   ├── [SUB-TAB: CLASSIFY]
│   │   ├── PhaseDivider ("Classify")
│   │   ├── ExecutiveVerdict
│   │   │   ├── QMS score display
│   │   │   ├── Verdict text
│   │   │   ├── HNDL badge
│   │   │   ├── CRITICAL count badge
│   │   │   └── DEPRECATED count badge
│   │   └── FourQuadrantGrid
│   │       ├── BankQMSCard (Q1)
│   │       ├── EcosystemQMSCard (Q2)
│   │       ├── ConfidentialityHorizonCard (Q3)
│   │       └── CriticalFindingCard (Q4)
│   │
│   └── [SUB-TAB: ANALYZE]
│       ├── PhaseDivider ("Analyze")
│       ├── QuantumSimulation
│       ├── CollapsibleSection ("Security Analysis Charts")
│       │   ├── LayerScoresBarChart (Recharts)
│       │   ├── EndpointSecurityBarChart (Recharts)
│       │   └── VendorRiskPieChart (Recharts)
│       ├── CollapsibleSection ("6-Layer Scoring Breakdown")
│       │   └── LayerScoreGrid (3-col)
│       ├── CollapsibleSection ("Endpoint Findings")
│       │   ├── VPNFindingsCard
│       │   └── APIFindingsCard
│       ├── ThreatActorAttribution
│       └── ScanConfidence
│
├── [TAB: REMEDIATION]
│   ├── SubTabBar [Recommend | Remediate]
│   │
│   ├── [SUB-TAB: RECOMMEND]
│   │   ├── PhaseDivider ("Recommend")
│   │   ├── RemediationTimeline
│   │   ├── PQCConfigGenerator (instance 1)
│   │   ├── RemediationTrackerKanban
│   │   └── ActionButtonsRow
│   │
│   └── [SUB-TAB: REMEDIATE]
│       ├── PhaseDivider ("Remediate")
│       └── PQCConfigGenerator (instance 2)
│
├── [TAB: INTELLIGENCE]
│   ├── SubTabBar [Predict | Simulate | Contagion]
│   │
│   ├── [SUB-TAB: PREDICT]
│   │   ├── PhaseDivider ("Predict")
│   │   └── QuantumRiskPredictor
│   │
│   ├── [SUB-TAB: SIMULATE]
│   │   ├── PhaseDivider ("Simulate")
│   │   └── HNDLSimulator
│   │
│   └── [SUB-TAB: CONTAGION]
│       ├── PhaseDivider ("Contagion")
│       └── ContagionAnalysis
│
├── [TAB: GOVERNANCE]
│   ├── SubTabBar [Comply | NQM | Innovate | Certify]
│   │
│   ├── [SUB-TAB: COMPLY]
│   │   ├── PhaseDivider ("Comply")
│   │   └── ComplianceDashboard
│   │
│   ├── [SUB-TAB: NQM]
│   │   ├── PhaseDivider ("NQM Compliance")
│   │   └── IndiaNQMTracker
│   │
│   ├── [SUB-TAB: INNOVATE]
│   │   ├── PhaseDivider ("Innovate")
│   │   └── EmergingTechDashboard
│   │
│   └── [SUB-TAB: CERTIFY]
│       ├── PhaseDivider ("Certify & Export")
│       ├── CBOMAttestation
│       ├── IntegrationActions
│       └── LockedFeaturesTeaser
│
└── [FLOATING]
    └── ThreatAssistant (bottom-right, always accessible)
```

---

## 5. Implementation Plan

### Phase 0: Pre-flight (no code changes)

- [ ] Verify `npm run build` passes cleanly
- [ ] Record screenshot baselines of every section for visual regression
- [ ] Document current scroll position offsets of each `PhaseDivider` `id` attribute

### Phase 1: Extract Tab Infrastructure (Results.jsx)

**Goal**: Add tab/sub-tab state + tab bar UI without changing content rendering yet.

**Step 1.1** — Add state variables after existing state declarations (around line 122):
```jsx
const [activeTab, setActiveTab] = useState('assessment');
const [activeSubTab, setActiveSubTab] = useState({
    assessment: 'classify',
    remediation: 'recommend',
    intelligence: 'predict',
    governance: 'comply',
});

const switchSubTab = (tab, sub) => {
    setActiveSubTab(prev => ({ ...prev, [tab]: sub }));
};
```

**Step 1.2** — Define tab configuration object (after state, before return):
```jsx
const TAB_CONFIG = {
    assessment: {
        label: 'Assessment',
        icon: Target,
        subTabs: [
            { key: 'classify', label: 'Classify', icon: Target },
            { key: 'analyze', label: 'Analyze', icon: Scan },
        ],
    },
    remediation: {
        label: 'Remediation',
        icon: ClipboardCheck,
        subTabs: [
            { key: 'recommend', label: 'Recommend', icon: ClipboardCheck },
            { key: 'remediate', label: 'Remediate', icon: Code },
        ],
    },
    intelligence: {
        label: 'Intelligence',
        icon: Brain,
        subTabs: [
            { key: 'predict', label: 'Predict', icon: Brain },
            { key: 'simulate', label: 'Simulate', icon: Skull },
            { key: 'contagion', label: 'Contagion', icon: Network },
        ],
    },
    governance: {
        label: 'Governance',
        icon: ShieldCheck,
        subTabs: [
            { key: 'comply', label: 'Comply', icon: ClipboardCheck },
            { key: 'nqm', label: 'NQM', icon: Flag },
            { key: 'innovate', label: 'Innovate', icon: Cpu },
            { key: 'certify', label: 'Certify', icon: Award },
        ],
    },
};
```

**Step 1.3** — Replace the existing `PHASE NAVIGATOR` bar (horizontal scroll) with a two-tier tab bar:

Main tab bar:
```jsx
<div style={{
    display: 'flex', gap: '0', marginBottom: '0',
    borderBottom: '1px solid var(--border-color)',
    position: 'sticky', top: 0, zIndex: 10,
    background: 'var(--bg-main)',
    padding: '0 0.5rem',
}}>
    {Object.entries(TAB_CONFIG).map(([key, cfg]) => {
        const Icon = cfg.icon;
        const isActive = activeTab === key;
        return (
            <button key={key} onClick={() => setActiveTab(key)} style={{
                flex: 1, padding: '0.75rem 0.5rem',
                background: 'none', border: 'none', cursor: 'pointer',
                borderBottom: isActive ? '2px solid var(--accent-cyan)' : '2px solid transparent',
                color: isActive ? 'var(--accent-cyan)' : 'var(--text-muted)',
                fontSize: '0.75rem', fontWeight: isActive ? 600 : 400,
                fontFamily: 'var(--font-mono)', textTransform: 'uppercase',
                letterSpacing: '0.06em', transition: 'all 0.2s ease',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
            }}>
                <Icon size={14} /> {cfg.label}
            </button>
        );
    })}
</div>
```

Sub-tab bar (rendered inside active tab's content area):
```jsx
<div style={{
    display: 'flex', gap: '0.5rem', marginBottom: '1.5rem',
    padding: '0.5rem', background: 'var(--bg-surface)',
    borderRadius: '10px', border: '1px solid var(--border-color)',
}}>
    {TAB_CONFIG[activeTab].subTabs.map(sub => {
        const SubIcon = sub.icon;
        const isActive = activeSubTab[activeTab] === sub.key;
        return (
            <button key={sub.key}
                onClick={() => switchSubTab(activeTab, sub.key)}
                style={{
                    flex: 1, padding: '0.5rem', borderRadius: '8px',
                    background: isActive ? 'rgba(0,180,255,0.1)' : 'transparent',
                    border: isActive ? '1px solid rgba(0,180,255,0.3)' : '1px solid transparent',
                    color: isActive ? 'var(--accent-cyan)' : 'var(--text-muted)',
                    cursor: 'pointer', fontSize: '0.72rem', fontWeight: isActive ? 600 : 400,
                    fontFamily: 'var(--font-mono)', textTransform: 'uppercase',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.3rem',
                    transition: 'all 0.2s ease',
                }}>
                <SubIcon size={12} /> {sub.label}
            </button>
        );
    })}
</div>
```

### Phase 2: Wrap Existing Content in Tab Conditionals

**Goal**: Wrap each existing section in `{activeTab === 'x' && activeSubTab.x === 'y' && ( ... )}` guards. No content changes.

**Step 2.1** — Wrap CLASSIFY content (Executive Verdict + 4-Quadrant Grid):
```jsx
{activeTab === 'assessment' && activeSubTab.assessment === 'classify' && (
    <>
        {/* existing PhaseDivider + Executive Verdict + 4-Quadrant Grid — UNCHANGED */}
    </>
)}
```

**Step 2.2** — Wrap ANALYZE content:
```jsx
{activeTab === 'assessment' && activeSubTab.assessment === 'analyze' && (
    <>
        {/* existing PhaseDivider + QuantumSimulation + Charts + 6-Layer + Endpoints + Threat Actor + Confidence — UNCHANGED */}
    </>
)}
```

**Step 2.3** — Wrap RECOMMEND content:
```jsx
{activeTab === 'remediation' && activeSubTab.remediation === 'recommend' && (
    <>
        {/* existing PhaseDivider + RemediationTimeline + PQCConfigGenerator(1) + Kanban + Action Buttons — UNCHANGED */}
    </>
)}
```

**Step 2.4** — Wrap REMEDIATE content:
```jsx
{activeTab === 'remediation' && activeSubTab.remediation === 'remediate' && (
    <>
        {/* existing PhaseDivider + PQCConfigGenerator(2) — UNCHANGED */}
    </>
)}
```

**Step 2.5** — Wrap PREDICT / SIMULATE / CONTAGION content:
```jsx
{activeTab === 'intelligence' && activeSubTab.intelligence === 'predict' && ( ... )}
{activeTab === 'intelligence' && activeSubTab.intelligence === 'simulate' && ( ... )}
{activeTab === 'intelligence' && activeSubTab.intelligence === 'contagion' && ( ... )}
```

**Step 2.6** — Wrap COMPLY / NQM / INNOVATE / CERTIFY content:
```jsx
{activeTab === 'governance' && activeSubTab.governance === 'comply' && ( ... )}
{activeTab === 'governance' && activeSubTab.governance === 'nqm' && ( ... )}
{activeTab === 'governance' && activeSubTab.governance === 'innovate' && ( ... )}
{activeTab === 'governance' && activeSubTab.governance === 'certify' && ( ... )}
```

### Phase 3: Make Header Sticky

**Goal**: Header and KPI row stay visible while user scrolls through tab content.

**Step 3.1** — Wrap header + KPI row + tab bar in a sticky container:
```jsx
<div style={{
    position: 'sticky',
    top: 0,
    zIndex: 20,
    background: 'var(--bg-main)',
    paddingBottom: '0.5rem',
    borderBottom: '1px solid var(--border-color)',
}}>
    {/* existing header JSX — UNCHANGED */}
    {/* existing KPI overview row — UNCHANGED */}
    {/* new main tab bar */}
</div>
```

### Phase 4: Move Action Buttons to Contextual Position

**Goal**: Move action buttons from mid-page to a more logical position.

**Step 4.1** — Move the Action Buttons row (Ecosystem Graph, Migration Roadmap, Full CBOM, Board Presentation) from after Endpoint Findings into the RECOMMEND sub-tab, below the Remediation Tracker Kanban.

This is a **cut-and-paste** operation within the same file. No code changes to the buttons themselves.

### Phase 5: Visual Polish

**Step 5.1** — Add subtle page-enter animation to tab content:
```css
@keyframes tabFadeIn {
    from { opacity: 0; transform: translateY(8px); }
    to { opacity: 1; transform: translateY(0); }
}
```
Apply to each tab content wrapper: `animation: 'tabFadeIn 0.3s ease-out'`

**Step 5.2** — Add `scroll-margin-top` to ensure smooth scroll still works with sticky header:
Each `PhaseDivider` already has `scrollMarginTop: '1rem'`. Update to accommodate sticky header height (~180px):
```jsx
scrollMarginTop: '12rem',
```

### Phase 6: Verify

- [ ] `npm run build` passes cleanly
- [ ] Each tab shows correct content
- [ ] No components removed or duplicated (beyond existing duplicates)
- [ ] All data bindings intact — no hardcoded/mock values introduced
- [ ] All existing animations preserved
- [ ] Phase navigator `id` attributes still present for deep linking
- [ ] ThreatAssistant still floating at bottom-right
- [ ] CollapsibleSection expand/collapse still works within each tab
- [ ] Remediation Tracker kanban click-to-move still works
- [ ] IntegrationActions (Jira/Slack/Teams/SIEM/Email) still functional

---

## 6. Risk Assessment

| Risk                                        | Mitigation                                                |
|---------------------------------------------|-----------------------------------------------------------|
| Tab state resets on navigation              | Tab state uses `useState` — persists during Results mount |
| Deep links to `#phase-classify` break       | Keep `id` attributes on PhaseDivider + add `useEffect` to auto-select tab from URL hash |
| Lazy-mounted components lose internal state | Components only remount when sub-tab changes; most use `scanData` prop (stateless view) |
| Sticky header height varies                 | Use `ref` to measure actual header height dynamically     |
| Long tab content still scrolls              | Expected — each tab is shorter than the current full page |

---

## 7. Files Modified

| File                             | Change Type | Description                                    |
|----------------------------------|-------------|------------------------------------------------|
| `src/pages/Results.jsx`          | Modify      | Add tab/sub-tab state, wrap sections in guards |
| `src/index.css`                  | Modify      | Add `tabFadeIn` keyframe animation             |
| No new files created             | —           | All changes are in-place                       |
| No files deleted                 | —           | —                                              |
| No component files modified      | —           | All 14 components remain unchanged             |

---

## 8. Testing Checklist

- [ ] Full build passes (`npm run build`)
- [ ] Assessment > Classify: Executive Verdict + 4-quadrant grid renders
- [ ] Assessment > Analyze: Charts + 6-Layer + Endpoints render
- [ ] Remediation > Recommend: Timeline + PQC Config + Kanban renders
- [ ] Remediation > Remediate: PQC Config (2nd instance) renders
- [ ] Intelligence > Predict: QuantumRiskPredictor renders
- [ ] Intelligence > Simulate: HNDLSimulator renders
- [ ] Intelligence > Contagion: ContagionAnalysis renders
- [ ] Governance > Comply: ComplianceDashboard renders
- [ ] Governance > NQM: IndiaNQMTracker renders
- [ ] Governance > Innovate: EmergingTechDashboard renders
- [ ] Governance > Certify: CBOM + Integrations + Locked features render
- [ ] KPI row displays real data from `data.*` fields
- [ ] Download Report button still works
- [ ] PQC Certificate button still works
- [ ] All integration buttons (Jira/Slack/Teams/SIEM/Email/ExportJSON) still work
- [ ] Responsive layout doesn't break at 768px, 1024px, 1440px widths
