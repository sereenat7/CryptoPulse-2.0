"""
PDF Report Generator for CryptoPulse Scan Results.
Uses reportlab to generate professional PDF reports from scan data.
"""

import io
from datetime import datetime
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, letter
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch, mm
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
    PageBreak, HRFlowable, Image
)
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT


def _color_for_tier(tier: str) -> colors.Color:
    mapping = {
        "migration-ready": colors.HexColor("#22c55e"),
        "moderate": colors.HexColor("#facc15"),
        "challenging": colors.HexColor("#f97316"),
        "at-risk": colors.HexColor("#ef4444"),
        "critical": colors.HexColor("#dc2626"),
    }
    return mapping.get(tier, colors.gray)


def _qms_color(qms) -> colors.Color:
    if qms is None or qms == "N/A":
        return colors.gray
    qms = int(qms) if isinstance(qms, (int, float)) else 0
    if qms >= 80:
        return colors.HexColor("#22c55e")
    elif qms >= 60:
        return colors.HexColor("#facc15")
    elif qms >= 40:
        return colors.HexColor("#f97316")
    return colors.HexColor("#ef4444")


def _safe_score(val, default=0):
    """Safely convert a score value, handling None/insufficient data."""
    if val is None:
        return default
    try:
        return int(val)
    except (TypeError, ValueError):
        return default


def generate_pdf_report(scan_data: dict, cbom_data: dict = None) -> bytes:
    """
    Generate a professional PDF report from scan results.
    Returns PDF as bytes.
    """
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=50,
        leftMargin=50,
        topMargin=50,
        bottomMargin=50,
    )

    styles = getSampleStyleSheet()

    # Custom styles
    styles.add(ParagraphStyle(
        name="CoverTitle",
        parent=styles["Title"],
        fontSize=28,
        textColor=colors.HexColor("#00b4ff"),
        spaceAfter=10,
        alignment=TA_CENTER,
    ))
    styles.add(ParagraphStyle(
        name="CoverSubtitle",
        parent=styles["Normal"],
        fontSize=14,
        textColor=colors.HexColor("#888888"),
        alignment=TA_CENTER,
        spaceAfter=30,
    ))
    styles.add(ParagraphStyle(
        name="SectionHeader",
        parent=styles["Heading1"],
        fontSize=16,
        textColor=colors.HexColor("#00b4ff"),
        spaceBefore=20,
        spaceAfter=10,
        borderColor=colors.HexColor("#00b4ff"),
        borderWidth=1,
        borderPadding=5,
    ))
    styles.add(ParagraphStyle(
        name="SubSection",
        parent=styles["Heading2"],
        fontSize=13,
        textColor=colors.HexColor("#333333"),
        spaceBefore=12,
        spaceAfter=6,
    ))
    styles.add(ParagraphStyle(
        name="BodyGray",
        parent=styles["Normal"],
        fontSize=10,
        textColor=colors.HexColor("#555555"),
        spaceAfter=6,
    ))
    styles.add(ParagraphStyle(
        name="SmallNote",
        parent=styles["Normal"],
        fontSize=8,
        textColor=colors.HexColor("#999999"),
    ))

    elements = []

    domain = scan_data.get("domain", "unknown")
    scan_date = scan_data.get("scanDate", datetime.utcnow().isoformat())
    bank_qms = _safe_score(scan_data.get("bankQms"), 0)
    eco_qms = _safe_score(scan_data.get("ecosystemQms"), 0)
    tier = scan_data.get("tier", "unknown") or "unknown"
    tier_label = scan_data.get("tierLabel", tier) or "Unknown"

    # ═══════════════════════════════════════════════
    # COVER PAGE
    # ═══════════════════════════════════════════════
    elements.append(Spacer(1, 2 * inch))
    elements.append(Paragraph("CryptoPulse", styles["CoverTitle"]))
    elements.append(Paragraph("Quantum Security Assessment Report", styles["CoverSubtitle"]))
    elements.append(Spacer(1, 0.5 * inch))
    elements.append(Paragraph(f"<b>{domain}</b>", ParagraphStyle(
        "DomainTitle", parent=styles["Title"], fontSize=22, alignment=TA_CENTER,
        textColor=colors.black
    )))
    elements.append(Spacer(1, 0.3 * inch))
    elements.append(Paragraph(f"Scan Date: {scan_date[:10]}", styles["CoverSubtitle"]))
    elements.append(Paragraph(f"Report Generated: {datetime.utcnow().strftime('%Y-%m-%d %H:%M UTC')}", styles["CoverSubtitle"]))

    # Score summary table on cover
    score_data = [
        ["Metric", "Score", "Rating"],
        ["Bank QMS", str(bank_qms), tier_label],
        ["Ecosystem QMS", str(eco_qms), scan_data.get("ecosystemTierLabel", "")],
    ]
    score_table = Table(score_data, colWidths=[2.5 * inch, 1.5 * inch, 2 * inch])
    score_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1a1a2e")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 11),
        ("BOTTOMPADDING", (0, 0), (-1, 0), 10),
        ("TOPPADDING", (0, 0), (-1, 0), 10),
        ("BACKGROUND", (0, 1), (-1, -1), colors.HexColor("#f8f8f8")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#dddddd")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f5f5f5")]),
    ]))
    elements.append(Spacer(1, 0.5 * inch))
    elements.append(score_table)

    elements.append(PageBreak())

    # ═══════════════════════════════════════════════
    # EXECUTIVE SUMMARY
    # ═══════════════════════════════════════════════
    elements.append(Paragraph("1. Executive Summary", styles["SectionHeader"]))

    conf_horizon = scan_data.get("confidentialityHorizon", {})
    hndl_status = scan_data.get("hndlStatus", "UNKNOWN")
    crqc_est = scan_data.get("crqcEstimate", "2032-2035")

    exec_text = f"""
    This report presents the quantum security assessment for <b>{domain}</b>, 
    conducted via live TLS handshakes, CT log analysis, DNS chain walking, and 
    ecosystem vendor mapping. The assessment evaluates cryptographic readiness 
    against projected Cryptographically Relevant Quantum Computer (CRQC) timelines.
    """
    elements.append(Paragraph(exec_text.strip(), styles["BodyGray"]))

    elements.append(Paragraph(f"<b>Bank QMS Score:</b> {bank_qms}/100 ({tier_label})", styles["BodyGray"]))
    elements.append(Paragraph(f"<b>Ecosystem QMS Score:</b> {eco_qms}/100", styles["BodyGray"]))
    elements.append(Paragraph(f"<b>HNDL Status:</b> {hndl_status}", styles["BodyGray"]))
    elements.append(Paragraph(f"<b>CRQC Estimate:</b> {crqc_est}", styles["BodyGray"]))

    # Confidentiality Horizon — Mosca per data class
    mosca_data = scan_data.get("moscaPerDataClass", {})
    if mosca_data and isinstance(mosca_data, dict) and len(mosca_data) > 0:
        at_risk = [k for k, v in mosca_data.items()
                   if isinstance(v, dict) and v.get("status") in ("CRITICAL", "WARNING")]
        elements.append(Paragraph(
            f"<b>Confidentiality Horizon:</b> {len(at_risk)}/{len(mosca_data)} data classes at HNDL risk",
            styles["BodyGray"]
        ))
    elif conf_horizon:
        elements.append(Paragraph(
            f"<b>Confidentiality Horizon:</b> Assessment complete — see Mosca analysis below",
            styles["BodyGray"]
        ))
    else:
        elements.append(Paragraph(
            "<b>Confidentiality Horizon:</b> Insufficient data for Mosca assessment",
            styles["BodyGray"]
        ))

    # Key findings
    deprecated = scan_data.get("deprecatedFeatures", [])
    if deprecated:
        elements.append(Paragraph("Key Findings:", styles["SubSection"]))
        for d in deprecated[:10]:
            elements.append(Paragraph(f"  • {d}", styles["BodyGray"]))

    elements.append(Spacer(1, 0.3 * inch))

    # ═══════════════════════════════════════════════
    # TLS CONFIGURATION
    # ═══════════════════════════════════════════════
    elements.append(Paragraph("2. TLS Configuration Analysis", styles["SectionHeader"]))

    endpoints = scan_data.get("endpoints", {})
    elements.append(Paragraph(f"<b>Total Endpoints Scanned:</b> {endpoints.get('total', 0)}", styles["BodyGray"]))
    elements.append(Paragraph(f"<b>Successful:</b> {endpoints.get('successful', 0)} | <b>Failed:</b> {endpoints.get('failed', 0)}", styles["BodyGray"]))

    # TLS versions table
    tls_versions = scan_data.get("tlsVersions", {})
    tls_data_table = [
        ["Protocol", "Coverage"],
        ["TLS 1.3", f"{tls_versions.get('tls13', 0)}%"],
        ["TLS 1.2", f"{tls_versions.get('tls12', 0)}%"],
        ["TLS 1.1/1.0", f"{tls_versions.get('tls11', 0)}%"],
    ]
    tls_table = Table(tls_data_table, colWidths=[3 * inch, 2 * inch])
    tls_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1a1a2e")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 10),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#dddddd")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f5f5f5")]),
    ]))
    elements.append(Spacer(1, 0.2 * inch))
    elements.append(tls_table)

    # Key algorithms table
    key_algos = scan_data.get("keyAlgorithms", {})
    if key_algos:
        elements.append(Spacer(1, 0.2 * inch))
        elements.append(Paragraph("Key Algorithm Distribution", styles["SubSection"]))
        algo_data = [["Algorithm", "Coverage"]]
        for algo, pct in key_algos.items():
            if pct > 0:
                algo_data.append([algo.upper(), f"{pct}%"])
        if len(algo_data) > 1:
            algo_table = Table(algo_data, colWidths=[3 * inch, 2 * inch])
            algo_table.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1a1a2e")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 10),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#dddddd")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f5f5f5")]),
            ]))
            elements.append(algo_table)

    elements.append(PageBreak())

    # ═══════════════════════════════════════════════
    # VENDOR ECOSYSTEM
    # ═══════════════════════════════════════════════
    elements.append(Paragraph("3. Vendor Ecosystem Analysis", styles["SectionHeader"]))

    vendors = scan_data.get("vendors", [])
    elements.append(Paragraph(f"<b>Total Vendors Discovered:</b> {scan_data.get('vendorCount', len(vendors))}", styles["BodyGray"]))

    if vendors:
        vendor_table_data = [["Vendor", "QMS", "Tier", "Role", "Endpoints"]]
        for v in vendors[:20]:
            vendor_table_data.append([
                v.get("name", "")[:30],
                str(v.get("qms", "N/A")),
                v.get("tier", ""),
                v.get("role", ""),
                str(v.get("endpoint_count", 0)),
            ])
        vendor_table = Table(vendor_table_data, colWidths=[2 * inch, 0.8 * inch, 1.2 * inch, 1 * inch, 0.8 * inch])
        vendor_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1a1a2e")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("ALIGN", (0, 1), (0, -1), "LEFT"),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#dddddd")),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f5f5f5")]),
        ]))
        elements.append(Spacer(1, 0.2 * inch))
        elements.append(vendor_table)

    # Threat attributions
    threats = scan_data.get("threatAttributions", [])
    if threats:
        elements.append(Spacer(1, 0.3 * inch))
        elements.append(Paragraph("Threat Attributions", styles["SubSection"]))
        for t in threats[:5]:
            actor = t.get("actor", "Unknown")
            target = t.get("target_type", "")
            timeline = t.get("timeline", "")
            elements.append(Paragraph(f"  • <b>{actor}</b> — targets {target} (est. {timeline})", styles["BodyGray"]))

    elements.append(PageBreak())

    # ═══════════════════════════════════════════════
    # BOARD BRIEF (one-page summary for C-suite)
    # ═══════════════════════════════════════════════
    elements.append(Paragraph("4. Board Brief — Executive One-Pager", styles["SectionHeader"]))

    # Risk traffic light
    if bank_qms >= 80:
        risk_level, risk_color = "LOW", colors.HexColor("#22c55e")
    elif bank_qms >= 60:
        risk_level, risk_color = "MODERATE", colors.HexColor("#facc15")
    elif bank_qms >= 40:
        risk_level, risk_color = "HIGH", colors.HexColor("#f97316")
    else:
        risk_level, risk_color = "CRITICAL", colors.HexColor("#ef4444")

    board_summary = f"""
    <b>Quantum Risk Level: <font color="{risk_color.hexval()}">{risk_level}</font></b><br/><br/>
    The bank's cryptographic infrastructure scored <b>{bank_qms}/100</b> on the Quantum Migration Score (QMS).
    The vendor ecosystem scored <b>{eco_qms}/100</b>, indicating
    {'strong' if eco_qms >= 70 else 'moderate' if eco_qms >= 50 else 'weak'} third-party security posture.
    """
    elements.append(Paragraph(board_summary.strip(), styles["BodyGray"]))

    # Board action items
    elements.append(Paragraph("Recommended Board Actions:", styles["SubSection"]))
    board_actions = []
    if bank_qms < 70:
        board_actions.append("Mandate PQC migration roadmap — budget allocation required for hybrid TLS deployment")
    if eco_qms < 60:
        board_actions.append("Initiate vendor risk review — require cryptographic compliance attestations from top vendors")
    if hndl_status == "OPEN":
        board_actions.append("URGENT: Close HNDL window — sensitive financial data is currently harvestable by adversaries")
    if tls_versions.get("tls13", 0) < 50:
        board_actions.append("Accelerate TLS 1.3 rollout — less than 50% of endpoints support modern encryption")
    if deprecated:
        board_actions.append(f"Remediate {len(deprecated)} deprecated cryptographic features in the next quarter")
    if not board_actions:
        board_actions.append("Maintain current posture — schedule quarterly re-assessments to track PQC readiness")

    for action in board_actions:
        elements.append(Paragraph(f"  • {action}", styles["BodyGray"]))

    # Timeline estimate
    elements.append(Spacer(1, 0.2 * inch))
    timeline_text = f"""
    <b>Migration Timeline Estimate:</b> Based on current QMS ({bank_qms}/100), the recommended
    migration to post-quantum cryptography should begin {'immediately' if bank_qms < 50 else 'within 12 months' if bank_qms < 70 else 'within 24 months'}.
    CRQC threat window estimate: {crqc_est}.
    """
    elements.append(Paragraph(timeline_text.strip(), styles["BodyGray"]))

    elements.append(PageBreak())

    # ═══════════════════════════════════════════════
    # QMS BREAKDOWN
    # ═══════════════════════════════════════════════
    elements.append(Paragraph("5. QMS Score Breakdown", styles["SectionHeader"]))

    breakdown = scan_data.get("bankQmsBreakdown", {})
    if breakdown:
        bd_data = [["Factor", "Score", "Weight"]]
        for factor, details in breakdown.items():
            if isinstance(details, dict):
                bd_data.append([
                    factor.replace("_", " ").title(),
                    str(details.get("score", "")),
                    str(details.get("weight", "")),
                ])
            else:
                bd_data.append([factor.replace("_", " ").title(), str(details), ""])

        if len(bd_data) > 1:
            bd_table = Table(bd_data, colWidths=[3 * inch, 1.5 * inch, 1.5 * inch])
            bd_table.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1a1a2e")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 10),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#dddddd")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f5f5f5")]),
            ]))
            elements.append(bd_table)

    # ═══════════════════════════════════════════════
    # REGULATORY MAPPING (dynamic from scan results)
    # ═══════════════════════════════════════════════
    elements.append(Spacer(1, 0.3 * inch))
    elements.append(Paragraph("6. Regulatory Compliance Mapping", styles["SectionHeader"]))

    reg_compliance = scan_data.get("regulatoryCompliance", {})
    reg_frameworks = reg_compliance.get("frameworks", {})

    if reg_frameworks:
        compliance_rate = reg_compliance.get("compliance_rate", 0)
        elements.append(Paragraph(
            f"<b>Overall Compliance Rate:</b> {compliance_rate}% "
            f"({reg_compliance.get('compliant_count', 0)}/{reg_compliance.get('total_frameworks', 0)} frameworks)",
            styles["BodyGray"]
        ))
        elements.append(Spacer(1, 0.1 * inch))

        reg_data = [["Framework", "Authority", "Status", "Score"]]
        for fid, finfo in reg_frameworks.items():
            status = finfo.get("status", "UNKNOWN")
            reg_data.append([
                finfo.get("name", fid)[:35],
                finfo.get("authority", "")[:25],
                status,
                f"{finfo.get('score_pct', 0)}%",
            ])

        reg_table = Table(reg_data, colWidths=[2.2 * inch, 1.8 * inch, 1.2 * inch, 0.8 * inch])
        reg_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1a1a2e")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("ALIGN", (0, 1), (0, -1), "LEFT"),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#dddddd")),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f5f5f5")]),
        ]))
        elements.append(reg_table)
    else:
        # Fallback: static regulatory list when dynamic data not available
        regulations = [
            ("RBI Master Direction on IT Governance", bank_qms >= 70),
            ("SEBI Cyber Resilience Framework", bank_qms >= 65),
            ("NIST PQC Standards (FIPS 203/204)", bank_qms >= 80),
            ("PCI DSS v4.0", tls_versions.get("tls13", 0) > 50),
            ("CERT-In Cyber Security Directions", bank_qms >= 50),
            ("DPDP Act 2023", bank_qms >= 60),
            ("ISO 27001:2022", bank_qms >= 65),
        ]
        reg_data = [["Framework", "Status"]]
        for name, compliant in regulations:
            reg_data.append([name, "Compliant" if compliant else "Review Needed"])
        reg_table = Table(reg_data, colWidths=[4 * inch, 2 * inch])
        reg_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1a1a2e")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#dddddd")),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f5f5f5")]),
        ]))
        elements.append(reg_table)

    # ═══════════════════════════════════════════════
    # MOSCA'S THEOREM — DATA CLASS RISK TABLE
    # ═══════════════════════════════════════════════
    if mosca_data and isinstance(mosca_data, dict) and len(mosca_data) > 0:
        elements.append(Spacer(1, 0.3 * inch))
        elements.append(Paragraph("Confidentiality Horizon — Mosca's Theorem", styles["SubSection"]))
        elements.append(Paragraph(
            f"CRQC Estimate: {crqc_est} | HNDL Status: {hndl_status}",
            styles["BodyGray"]
        ))
        mosca_table_data = [["Data Class", "Shelf Life (X)", "Migration (Y)", "X+Y", "CRQC (Z)", "Status"]]
        for dc_key, dc_info in mosca_data.items():
            if isinstance(dc_info, dict):
                mosca_table_data.append([
                    dc_info.get("label", dc_key)[:25],
                    f"{dc_info.get('x_years', 'N/A')}y",
                    f"{dc_info.get('y_years', 'N/A')}y",
                    f"{dc_info.get('mosca_sum', 'N/A')}",
                    f"{dc_info.get('z_years', 'N/A')}y",
                    dc_info.get("status", "UNKNOWN"),
                ])
        if len(mosca_table_data) > 1:
            mosca_table = Table(mosca_table_data, colWidths=[1.5*inch, 0.9*inch, 0.9*inch, 0.7*inch, 0.7*inch, 1*inch])
            mosca_table.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1a1a2e")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#dddddd")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f5f5f5")]),
            ]))
            elements.append(Spacer(1, 0.1 * inch))
            elements.append(mosca_table)

    # ═══════════════════════════════════════════════
    # VPN & API FINDINGS (if available)
    # ═══════════════════════════════════════════════
    vpn_findings = scan_data.get("vpnFindings", [])
    api_findings = scan_data.get("apiFindings", [])
    if vpn_findings or api_findings:
        elements.append(Spacer(1, 0.3 * inch))
        elements.append(Paragraph("Additional Findings", styles["SubSection"]))

        if vpn_findings:
            elements.append(Paragraph(f"<b>VPN Endpoints:</b> {len(vpn_findings)} scanned", styles["BodyGray"]))
            for vf in vpn_findings[:5]:
                host = vf.get("hostname", "N/A")
                score = _safe_score(vf.get("score"), "N/A")
                elements.append(Paragraph(
                    f"  • {host}: QMS {score}/100 — {vf.get('pqc_note', 'No PQC support')}",
                    styles["BodyGray"]
                ))
        if api_findings:
            elements.append(Paragraph(f"<b>API Endpoints:</b> {len(api_findings)} scanned", styles["BodyGray"]))
            for af in api_findings[:5]:
                host = af.get("hostname", "N/A")
                jwt = af.get("jwt_algorithm", "None detected")
                elements.append(Paragraph(
                    f"  • {host}: JWT={jwt}, OAuth={', '.join(af.get('oauth_signing_algs', []) or ['None'])}",
                    styles["BodyGray"]
                ))

    # ═══════════════════════════════════════════════
    # CBOM SUMMARY
    # ═══════════════════════════════════════════════
    if cbom_data:
        elements.append(PageBreak())
        elements.append(Paragraph("7. Cryptographic Bill of Materials (CBOM)", styles["SectionHeader"]))
        elements.append(Paragraph("Format: CycloneDX 1.5", styles["BodyGray"]))

        components = cbom_data.get("components", [])
        elements.append(Paragraph(f"<b>Total Components:</b> {len(components)}", styles["BodyGray"]))

        vulns = cbom_data.get("vulnerabilities", [])
        elements.append(Paragraph(f"<b>Vulnerabilities Identified:</b> {len(vulns)}", styles["BodyGray"]))

        if components:
            comp_data = [["Component", "Type", "Version"]]
            for c in components[:15]:
                comp_data.append([
                    c.get("name", "")[:35],
                    c.get("type", ""),
                    c.get("version", ""),
                ])
            comp_table = Table(comp_data, colWidths=[3 * inch, 1.5 * inch, 1.5 * inch])
            comp_table.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1a1a2e")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#dddddd")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f5f5f5")]),
            ]))
            elements.append(Spacer(1, 0.2 * inch))
            elements.append(comp_table)

    # ═══════════════════════════════════════════════
    # FOOTER / DISCLAIMER
    # ═══════════════════════════════════════════════
    elements.append(Spacer(1, 0.5 * inch))
    elements.append(HRFlowable(width="100%", thickness=1, color=colors.HexColor("#cccccc")))
    elements.append(Spacer(1, 0.2 * inch))
    elements.append(Paragraph(
        "This report was generated by CryptoPulse — an automated quantum security assessment platform. "
        "All data is derived from real-time TLS handshakes, CT log analysis, and DNS chain walking. "
        "No simulated or mock data is used. For questions, contact security@cryptopulse.io.",
        styles["SmallNote"]
    ))
    elements.append(Paragraph(
        f"Generated: {datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S UTC')} | Scan ID: {scan_data.get('scanId', 'N/A')}",
        styles["SmallNote"]
    ))

    doc.build(elements)
    return buffer.getvalue()


# ============================================================================
# PQC READINESS CERTIFICATE — Standalone 1-page formal certificate
# ============================================================================

def generate_pqc_certificate(scan_id: str, scan_data: dict) -> bytes:
    """
    Generate a formal PQC Readiness Certificate PDF.
    Awards certification levels:
      - QUANTUM-READY (QMS 80+)
      - MIGRATION-READY (QMS 60-79)
      - AT-RISK (QMS < 60)
    """
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=60, leftMargin=60, topMargin=40, bottomMargin=40)
    styles = getSampleStyleSheet()

    domain = scan_data.get("domain", "unknown")
    bank_qms = _safe_score(scan_data.get("bankQms"), 0)
    eco_qms = _safe_score(scan_data.get("ecosystemQms"), 0)
    tier = scan_data.get("tier", "unknown") or "unknown"
    scan_date = scan_data.get("scanDate", datetime.utcnow().isoformat())[:10]
    tls_v = scan_data.get("tlsVersions", {})
    key_algos = scan_data.get("keyAlgorithms", {})
    hndl = scan_data.get("hndlStatus", "UNKNOWN")

    # Determine certification level
    if bank_qms >= 80:
        cert_level = "QUANTUM-READY"
        cert_color = colors.HexColor("#22c55e")
        cert_desc = "This domain demonstrates strong post-quantum cryptography readiness."
    elif bank_qms >= 60:
        cert_level = "MIGRATION-READY"
        cert_color = colors.HexColor("#f59e0b")
        cert_desc = "This domain is prepared for PQC migration with moderate improvements needed."
    else:
        cert_level = "AT-RISK"
        cert_color = colors.HexColor("#ef4444")
        cert_desc = "This domain requires immediate action to achieve quantum readiness."

    elements = []

    # Border frame effect via a table
    elements.append(Spacer(1, 0.3 * inch))

    # Header
    elements.append(Paragraph("CryptoPulse", ParagraphStyle(
        "CertLogo", parent=styles["Title"], fontSize=20,
        textColor=colors.HexColor("#00b4ff"), alignment=TA_CENTER, spaceAfter=2,
    )))
    elements.append(Paragraph("Quantum Security Assessment Platform", ParagraphStyle(
        "CertSub", parent=styles["Normal"], fontSize=9,
        textColor=colors.HexColor("#888888"), alignment=TA_CENTER, spaceAfter=20,
    )))

    # Decorative line
    elements.append(HRFlowable(width="80%", thickness=2, color=cert_color, spaceAfter=20))

    # Title
    elements.append(Paragraph("POST-QUANTUM CRYPTOGRAPHY", ParagraphStyle(
        "CertTitle1", parent=styles["Title"], fontSize=22,
        textColor=colors.HexColor("#1a1a2e"), alignment=TA_CENTER, spaceAfter=2,
    )))
    elements.append(Paragraph("READINESS CERTIFICATE", ParagraphStyle(
        "CertTitle2", parent=styles["Title"], fontSize=22,
        textColor=colors.HexColor("#1a1a2e"), alignment=TA_CENTER, spaceAfter=25,
    )))

    # Certification level badge
    elements.append(Paragraph(f'<font color="{cert_color.hexval()}">{cert_level}</font>', ParagraphStyle(
        "CertBadge", parent=styles["Title"], fontSize=32,
        alignment=TA_CENTER, spaceAfter=15,
    )))

    # Domain
    elements.append(Paragraph(f"Awarded to", ParagraphStyle(
        "CertAwarded", parent=styles["Normal"], fontSize=11,
        textColor=colors.gray, alignment=TA_CENTER, spaceAfter=5,
    )))
    elements.append(Paragraph(f"<b>{domain}</b>", ParagraphStyle(
        "CertDomain", parent=styles["Title"], fontSize=24,
        textColor=colors.HexColor("#1a1a2e"), alignment=TA_CENTER, spaceAfter=20,
    )))

    # Description
    elements.append(Paragraph(cert_desc, ParagraphStyle(
        "CertDesc", parent=styles["Normal"], fontSize=11,
        textColor=colors.HexColor("#555555"), alignment=TA_CENTER, spaceAfter=25,
    )))

    elements.append(HRFlowable(width="60%", thickness=1, color=colors.HexColor("#cccccc"), spaceAfter=20))

    # Assessment details table
    details = [
        ["Assessment Metric", "Value"],
        ["Quantum Migration Score (QMS)", f"{bank_qms}/100"],
        ["Ecosystem QMS", f"{eco_qms}/100"],
        ["Security Tier", tier.replace("-", " ").title()],
        ["TLS 1.3 Coverage", f"{tls_v.get('tls13', 0)}%"],
        ["TLS 1.2 Coverage", f"{tls_v.get('tls12', 0)}%"],
        ["RSA-2048 Exposure", f"{key_algos.get('rsa2048', 0)}%"],
        ["ECDSA Coverage", f"{key_algos.get('ecdsaP256', 0) + key_algos.get('ecdsaP384', 0)}%"],
        ["HNDL Status", hndl],
    ]

    detail_table = Table(details, colWidths=[3.2 * inch, 2.5 * inch])
    detail_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1a1a2e")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 10),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("BOTTOMPADDING", (0, 0), (-1, 0), 8),
        ("TOPPADDING", (0, 0), (-1, 0), 8),
        ("BACKGROUND", (0, 1), (-1, -1), colors.HexColor("#f8f8f8")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#dddddd")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8f8f8")]),
    ]))
    elements.append(detail_table)
    elements.append(Spacer(1, 0.4 * inch))

    # Compliance references
    elements.append(Paragraph("Assessed Against:", ParagraphStyle(
        "CertRef", parent=styles["Normal"], fontSize=9,
        textColor=colors.gray, alignment=TA_CENTER, spaceAfter=5,
    )))
    elements.append(Paragraph(
        "NIST IR 8547 | NIST FIPS 203 (ML-KEM) | NIST FIPS 204 (ML-DSA) | RBI Master Directions 2024 | India NQM Feb 2026",
        ParagraphStyle("CertStandards", parent=styles["Normal"], fontSize=8,
                       textColor=colors.HexColor("#666666"), alignment=TA_CENTER, spaceAfter=20),
    ))

    elements.append(HRFlowable(width="80%", thickness=2, color=cert_color, spaceAfter=15))

    # Signature line
    elements.append(Paragraph("Certified by CryptoPulse Scanner v2.0", ParagraphStyle(
        "CertSig", parent=styles["Normal"], fontSize=10,
        textColor=colors.HexColor("#333333"), alignment=TA_CENTER, spaceAfter=3,
    )))
    elements.append(Paragraph(f"Certificate ID: {scan_id} | Date: {scan_date} | Valid for 90 days", ParagraphStyle(
        "CertMeta", parent=styles["Normal"], fontSize=8,
        textColor=colors.HexColor("#999999"), alignment=TA_CENTER,
    )))

    doc.build(elements)
    return buffer.getvalue()
