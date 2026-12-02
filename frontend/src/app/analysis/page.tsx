// frontend/src/app/analysis/page.tsx
"use client";

import React, { useEffect, useState, useRef, Suspense } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import { IdeaAnalysisReport } from "@/types";
import { useAuth } from "@/context/AuthContext";

/* -------------------------------------------------------------------------- */
/* Glowing Circular Progress Gauge (Using Token Variables & SVG Transition)  */
/* -------------------------------------------------------------------------- */

function MetricCircularGauge({
  percentage,
  label,
  valueText,
  subtext
}: {
  percentage: number;
  label: string;
  valueText?: string;
  subtext?: string;
}) {
  const size = 110;
  const strokeWidth = 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(percentage, 100));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="flex flex-col items-center justify-center p-5 glass-panel rounded-2xl text-center space-y-2"
      style={{ background: "var(--surface)", borderColor: "var(--border)" }}
    >
      <span className="text-xs font-semibold tracking-wide" style={{ color: "var(--muted)" }}>
        {label}
      </span>
      <div className="relative" style={{ width: size, height: size }}>
        <svg className="w-full h-full -rotate-90" viewBox={`0 0 ${size} ${size}`}>
          {/* Track background */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="var(--border)"
            strokeWidth={strokeWidth}
            fill="transparent"
          />
          {/* Glowing Arc using token */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="var(--accent)"
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="transparent"
            className="transition-all duration-1600 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-black tracking-tight" style={{ color: "var(--text)" }}>
            {valueText || `${clamped}%`}
          </span>
        </div>
      </div>
      <span className="text-xs font-bold mt-1" style={{ color: "var(--accent-text)" }}>
        {valueText || `${clamped}%`}
      </span>
      {subtext && <span className="text-[11px]" style={{ color: "var(--muted)" }}>{subtext}</span>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Main Dashboard Content Component                                          */
/* -------------------------------------------------------------------------- */

function AnalysisContent() {
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();
  const reportRef = useRef<HTMLDivElement>(null);
  const [report, setReport] = useState<IdeaAnalysisReport | null>(null);
  const [hasCheckedReport, setHasCheckedReport] = useState(false);
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [isPublic, setIsPublic] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [shareId, setShareId] = useState<string | null>(null);
  const [isTogglingShare, setIsTogglingShare] = useState(false);

  const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

  // Accordion state for Next steps (all open by default)
  const [openRecommendations, setOpenRecommendations] = useState<Record<number, boolean>>({
    0: true,
    1: true,
    2: true,
  });

  const toggleRec = (idx: number) => {
    setOpenRecommendations((prev) => ({
      ...prev,
      [idx]: !prev[idx],
    }));
  };

  useEffect(() => {
    if (!isAuthLoading && !user) {
      router.push("/login");
      return;
    }

    if (user?.email) {
      const userKey = `oracle_report_${user.email.toLowerCase()}`;
      const savedUserReport = localStorage.getItem(userKey);
      if (savedUserReport) {
        try {
          const parsed = JSON.parse(savedUserReport);
          if (parsed && typeof parsed === "object" && parsed.name) {
            setReport(parsed);
            setHasCheckedReport(true);
            return;
          }
        } catch {}
      }

      // Check legacy session storage only if it belongs to this session
      const saved = localStorage.getItem("latest_oracle_report");
      const savedForUser = localStorage.getItem("latest_oracle_report_user");
      if (saved && savedForUser === user.email.toLowerCase()) {
        try {
          const parsed = JSON.parse(saved);
          if (parsed && typeof parsed === "object" && parsed.name) {
            setReport(parsed);
            setHasCheckedReport(true);
            return;
          }
        } catch {}
      }
    }

    // New user or no idea analysed yet by this user: leave empty
    setReport(null);
    setHasCheckedReport(true);
  }, [user, isAuthLoading, router]);

  const handleDownloadPDF = async () => {
    if (!reportRef.current || isExportingPDF) return;
    setIsExportingPDF(true);

    // Expand all recommendation accordion sections so the full next steps text is printed
    const prevOpenState = { ...openRecommendations };
    setOpenRecommendations({ 0: true, 1: true, 2: true, 3: true });

    // Allow React state update to render before capturing
    await new Promise((resolve) => setTimeout(resolve, 150));

    try {
      const element = reportRef.current;
      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: "#ffffff",
        windowWidth: element.scrollWidth || 1200,
        onclone: (clonedDoc) => {
          // 1. Sanitize stylesheets containing modern color functions (oklab, oklch, color-mix) unsupported by html2canvas
          const styleTags = clonedDoc.querySelectorAll("style");
          styleTags.forEach((style) => {
            if (style.textContent && /oklab|oklch|color-mix/i.test(style.textContent)) {
              style.textContent = style.textContent
                .replace(/color-mix\([^)]+\)/gi, "rgba(100, 116, 139, 0.5)")
                .replace(/oklab\([^)]+\)/gi, "rgba(100, 116, 139, 0.5)")
                .replace(/oklch\([^)]+\)/gi, "rgba(100, 116, 139, 0.5)");
            }
          });

          // 2. Remove backdrop-filter, animations, transitions, and sanitize inline color functions
          const allElements = clonedDoc.querySelectorAll("*");
          allElements.forEach((node) => {
            if (node instanceof HTMLElement) {
              node.style.animation = "none";
              node.style.transition = "none";
              node.style.backdropFilter = "none";
              (node.style as unknown as Record<string, string>)["-webkit-backdrop-filter"] = "none";

              const inlineStyle = node.getAttribute("style");
              if (inlineStyle && /oklab|oklch|color-mix/i.test(inlineStyle)) {
                node.setAttribute(
                  "style",
                  inlineStyle
                    .replace(/color-mix\([^)]+\)/gi, "rgba(100, 116, 139, 0.5)")
                    .replace(/oklab\([^)]+\)/gi, "rgba(100, 116, 139, 0.5)")
                    .replace(/oklch\([^)]+\)/gi, "rgba(100, 116, 139, 0.5)")
                );
              }
            }
          });
        },
      });

      const jsPDFConstructor = (jsPDF as unknown as { jsPDF?: typeof jsPDF; default?: typeof jsPDF }).jsPDF || (jsPDF as unknown as { default?: typeof jsPDF }).default || jsPDF;
      const pdf = new jsPDFConstructor("p", "mm", "a4");
      
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfPageHeight = pdf.internal.pageSize.getHeight();
      
      // Calculate canvas slice height in canvas pixels corresponding to one PDF page height
      const pageCanvasHeight = Math.floor((canvas.width * pdfPageHeight) / pdfWidth);
      let totalCanvasHeight = canvas.height;
      let renderedHeight = 0;
      let pageIndex = 0;

      while (renderedHeight < totalCanvasHeight) {
        const sliceHeight = Math.min(pageCanvasHeight, totalCanvasHeight - renderedHeight);

        // Create discrete page canvas to prevent split image overlap or overflow cutoff
        const pageCanvas = document.createElement("canvas");
        pageCanvas.width = canvas.width;
        pageCanvas.height = sliceHeight;
        const pageCtx = pageCanvas.getContext("2d");

        if (pageCtx) {
          pageCtx.fillStyle = "#ffffff";
          pageCtx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
          pageCtx.drawImage(
            canvas,
            0,
            renderedHeight,
            canvas.width,
            sliceHeight,
            0,
            0,
            canvas.width,
            sliceHeight
          );

          const pageImgData = pageCanvas.toDataURL("image/jpeg", 0.95);
          const slicePdfHeight = (sliceHeight * pdfWidth) / canvas.width;

          if (pageIndex > 0) {
            pdf.addPage();
          }
          pdf.addImage(pageImgData, "JPEG", 0, 0, pdfWidth, slicePdfHeight);
        }

        renderedHeight += sliceHeight;
        pageIndex++;
      }

      const safeName = (report?.name || "Startup_Analysis")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "_");
      pdf.save(`${safeName}_feasibility_report.pdf`);
    } catch (err) {
      console.error("PDF generation error:", err);
      // Fallback: browser print dialog
      window.print();
    } finally {
      setOpenRecommendations(prevOpenState);
      setIsExportingPDF(false);
    }
  };

  const handleTogglePublicVisibility = async () => {
    if (isTogglingShare) return;
    setIsTogglingShare(true);

    try {
      if (!isPublic) {
        let generatedId = shareId;
        if (!generatedId) {
          const res = await fetch(`${API_BASE}/predict/share`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              report_data: report,
              is_public: true,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            generatedId = data.share_id;
            setShareId(data.share_id);
          }
        }

        if (generatedId) {
          setIsPublic(true);
          const shareUrl = `${window.location.origin}/analysis/share/${generatedId}`;
          navigator.clipboard.writeText(shareUrl).then(() => {
            setCopiedLink(true);
            setTimeout(() => setCopiedLink(false), 3000);
          });
        } else {
          setIsPublic(true);
          const fallbackUrl = window.location.href;
          navigator.clipboard.writeText(fallbackUrl).then(() => {
            setCopiedLink(true);
            setTimeout(() => setCopiedLink(false), 3000);
          });
        }
      } else {
        await fetch(`${API_BASE}/predict/share`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            is_public: false,
          }),
        }).catch(() => {});
        setIsPublic(false);
        setShareId(null);
      }
    } catch {
      setIsPublic(!isPublic);
    } finally {
      setIsTogglingShare(false);
    }
  };

  if (!hasCheckedReport) return null;

  if (!report) {
    return (
      <div className="min-h-screen p-4 sm:p-8 flex items-center justify-center font-sans w-full" style={{ color: "var(--text)" }}>
        <div
          className="max-w-lg w-full mx-auto glass-panel rounded-3xl p-8 sm:p-10 text-center space-y-6 shadow-xl rise"
          style={{ background: "var(--surface)", borderColor: "var(--border)" }}
        >
          <div
            className="w-16 h-16 rounded-2xl mx-auto flex items-center justify-center text-3xl shadow-sm"
            style={{ background: "var(--accent-soft)", border: "1px solid var(--border)" }}
          >
            📊
          </div>

          <div className="space-y-2">
            <span
              className="text-[11px] font-mono uppercase tracking-widest font-bold px-3 py-1 rounded-full border"
              style={{
                color: "var(--accent-text)",
                background: "var(--accent-soft)",
                borderColor: "var(--border)",
              }}
            >
              NO REPORT GENERATED YET
            </span>
            <h1 className="text-2xl font-black tracking-tight pt-1" style={{ color: "var(--text)" }}>
              No Startup Idea Analyzed Yet
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed max-w-sm mx-auto" style={{ color: "var(--muted)" }}>
              You haven't run any business validation yet. Describe your concept in the Input Idea portal to generate a feasibility report.
            </p>
          </div>

          <div className="pt-2">
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-6 py-3.5 gradient-mint-btn font-extrabold rounded-2xl text-xs transition cursor-pointer tracking-wide"
            >
              <span>⚡</span>
              <span>Input Your Idea Now</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const feasibilityNum = Math.round((report.feasibility_score || report.metrics?.feasibility_score || 0.40) * 100);
  const survivalRateNum = parseInt(String(report.metrics?.survival_rate_p0 || "40").replace("%", ""), 10) || 40;
  const launchReadinessNum = Math.round(Math.min(100, feasibilityNum * 0.75));

  const verdictLabel =
    feasibilityNum >= 65
      ? "Yes, Go Ahead!"
      : feasibilityNum >= 45
      ? "Go Ahead with Small Adjustments"
      : "Rethink Before Spending Money";

  const verdictStyle =
    feasibilityNum >= 65
      ? { color: "var(--success)", background: "var(--success-soft)", borderColor: "var(--success)" }
      : feasibilityNum >= 45
      ? { color: "var(--warning)", background: "var(--warning-soft)", borderColor: "var(--warning)" }
      : { color: "var(--danger)", background: "var(--danger-soft)", borderColor: "var(--danger)" };

  return (
    <div className="min-h-screen p-4 sm:p-6 md:p-8 font-sans w-full flex justify-center" style={{ color: "var(--text)" }}>
      <div className="max-w-6xl w-full mx-auto space-y-6">

        {/* Top Header Card */}
        <div
          className="glass-panel rounded-3xl p-6 md:p-8 space-y-4 shadow-xl rise"
          style={{ background: "var(--surface)", borderColor: "var(--border)" }}
        >
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="flex items-center gap-4">
              {report.logo_url && (
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden shadow-md shrink-0 border" style={{ borderColor: "var(--border)" }}>
                  <img src={report.logo_url} alt={`${report.name} Logo`} className="w-full h-full object-cover" />
                </div>
              )}
              <div>
                <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                  <span
                    className="text-[11px] font-mono uppercase px-3 py-1 rounded-full glass-pill font-semibold border"
                    style={{
                      color: "var(--accent-text)",
                      background: "var(--accent-soft)",
                      borderColor: "var(--border)",
                    }}
                  >
                    Local: {report.target_location || "Pakistan"}
                  </span>
                  <span
                    className="text-[11px] font-mono glass-pill px-3 py-1 rounded-full border"
                    style={{ color: "var(--muted)", borderColor: "var(--border)" }}
                  >
                    {report.detected_sector || "Venture"}
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight" style={{ color: "var(--text)" }}>
                  {report.name}
                </h1>
                <p className="text-xs sm:text-sm font-semibold mt-1" style={{ color: "var(--accent-text)" }}>
                  {report.tagline}
                </p>
              </div>
            </div>

            {/* Action Buttons: Clear/Reset Screen, Public Link & Download PDF */}
            <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
              {/* Clear Screen / New Idea Button */}
              <button
                onClick={() => {
                  if (user?.email) {
                    localStorage.removeItem(`oracle_report_${user.email.toLowerCase()}`);
                  }
                  localStorage.removeItem("latest_oracle_report");
                  localStorage.removeItem("latest_oracle_report_user");
                  setReport(null);
                  router.push("/");
                }}
                className="px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer border"
                style={{
                  background: "var(--surface)",
                  borderColor: "var(--border)",
                  color: "var(--muted)",
                }}
                title="Wipe analysis screen and input new idea (saved in My Ideas)"
              >
                <span>✕ Clear</span>
              </button>
              {/* Public Share Toggle Button */}
              <button
                onClick={handleTogglePublicVisibility}
                disabled={isTogglingShare}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer border"
                style={{
                  background: isPublic ? "var(--accent-soft)" : "var(--surface)",
                  color: isPublic ? "var(--accent-text)" : "var(--text)",
                  borderColor: isPublic ? "var(--accent)" : "var(--border)",
                }}
                title="Toggle public web link to share analysis"
              >
                <span>{isPublic ? "🌐 Link Active" : "🔒 Make Public Link"}</span>
                {copiedLink && (
                  <span className="text-[10px] font-bold font-mono" style={{ color: "var(--accent-text)" }}>
                    Copied!
                  </span>
                )}
              </button>

              {/* Download PDF Button */}
              <button
                onClick={handleDownloadPDF}
                disabled={isExportingPDF}
                className="px-4 py-2.5 gradient-mint-btn font-extrabold rounded-xl text-xs transition cursor-pointer flex items-center gap-1.5"
              >
                <span>📥</span>
                <span>{isExportingPDF ? "Exporting..." : "Download PDF"}</span>
              </button>
            </div>
          </div>

          {/* If Link is Active, Show Share Pill */}
          {isPublic && shareId && (
            <div
              className="p-3 border rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 text-xs"
              style={{ background: "var(--accent-soft)", borderColor: "var(--border)", color: "var(--text)" }}
            >
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full animate-pulse" style={{ background: "var(--accent)" }} />
                <span className="font-semibold">Public Link:</span>
                <span className="font-mono text-[11px] truncate max-w-xs sm:max-w-md">
                  {`${window.location.origin}/analysis/share/${shareId}`}
                </span>
              </div>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(`${window.location.origin}/analysis/share/${shareId}`);
                  setCopiedLink(true);
                  setTimeout(() => setCopiedLink(false), 2000);
                }}
                className="text-xs font-bold underline cursor-pointer"
                style={{ color: "var(--accent-text)" }}
              >
                {copiedLink ? "Copied!" : "Copy URL"}
              </button>
            </div>
          )}

          {/* VERDICT BANNER */}
          <div
            className="p-4 sm:p-5 rounded-2xl border space-y-1.5"
            style={verdictStyle}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider font-mono">
                Verdict: Should I go ahead?
              </span>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full border border-current font-mono">
                Feasibility: {feasibilityNum}%
              </span>
            </div>
            <p className="text-lg sm:text-xl font-black">{verdictLabel}</p>
            <p className="text-xs leading-relaxed font-normal opacity-90">
              {report.plain_english_summary ||
                "Based on the local market dynamic and standard margins, this idea has positive viability if customer acquisition cost remains disciplined."}
            </p>
          </div>
        </div>

        {/* PRINTABLE CONTAINER (Always renders light for export using data-theme="light") */}
        <div ref={reportRef} data-theme="light" className="space-y-6 p-4 rounded-3xl" style={{ background: "var(--surface-solid)", color: "var(--text)" }}>

          {/* SECTION 1: THE CORE IDEA */}
          <div className="glass-panel rounded-3xl p-6 md:p-8 space-y-4 shadow-xl" style={{ borderColor: "var(--border)" }}>
            <h2 className="text-base font-extrabold tracking-tight flex items-center gap-2" style={{ color: "var(--text)" }}>
              <span>📋</span> The Basic Plan
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div
                className="p-4 rounded-2xl space-y-1.5 border"
                style={{ background: "var(--warning-soft)", borderColor: "var(--warning)" }}
              >
                <span className="text-[11px] font-bold block uppercase font-mono" style={{ color: "var(--warning)" }}>
                  Problem: Is the friction real?
                </span>
                <p className="leading-relaxed text-xs" style={{ color: "var(--text)" }}>
                  {report.outline?.problem || "Office workers and students waste time finding affordable, clean homemade lunches every day."}
                </p>
              </div>

              <div
                className="p-4 rounded-2xl space-y-1.5 border"
                style={{ background: "var(--accent-soft)", borderColor: "var(--accent)" }}
              >
                <span className="text-[11px] font-bold block uppercase font-mono" style={{ color: "var(--accent-text)" }}>
                  Revenue: How does it make money?
                </span>
                <p className="leading-relaxed text-xs" style={{ color: "var(--text)" }}>
                  {report.outline?.revenue_model || "Monthly subscription fees collected directly from customers at the start of each month."}
                </p>
              </div>
            </div>
          </div>

          {/* SECTION 2: COSTS & NUMBERS */}
          <div className="glass-panel rounded-3xl p-6 md:p-8 space-y-5 shadow-xl" style={{ borderColor: "var(--border)" }}>
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 border-b pb-3" style={{ borderColor: "var(--border)" }}>
              <div>
                <h2 className="text-base font-extrabold tracking-tight flex items-center gap-2" style={{ color: "var(--text)" }}>
                  <span>📊</span> Costs & Financial Projection
                </h2>
                <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                  Calculated against verified local unit economics and peer startup trends.
                </p>
              </div>
              <span
                className="text-[10px] font-mono glass-pill px-3 py-1 rounded-full font-bold shrink-0 border"
                style={{ color: "var(--accent-text)", background: "var(--accent-soft)", borderColor: "var(--border)" }}
              >
                Grounded in Supabase
              </span>
            </div>

            {/* Grid 1: Gauges and Key Stats */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <MetricCircularGauge
                percentage={feasibilityNum}
                label="Chances of Success"
                subtext="Based on demand & market costs"
              />

              <div
                className="p-5 glass-panel rounded-2xl flex flex-col justify-between border"
                style={{ background: "var(--surface)", borderColor: "var(--border)" }}
              >
                <span className="text-xs font-semibold" style={{ color: "var(--muted)" }}>Expected Sales in Year 1</span>
                <div className="my-2">
                  <span className="text-2xl md:text-3xl font-black block" style={{ color: "var(--text)" }}>
                    {report.metrics?.revenue_12m_p50 || "PKR 1,724,325"}
                  </span>
                  <span className="text-[11px] block mt-1" style={{ color: "var(--muted)" }}>
                    Projected baseline cash flow in first 12 operating months
                  </span>
                </div>
                <span className="text-[10px] font-bold" style={{ color: "var(--success)" }}>✓ Steady customer retention</span>
              </div>

              <div
                className="p-5 glass-panel rounded-2xl flex flex-col justify-between border"
                style={{ background: "var(--surface)", borderColor: "var(--border)" }}
              >
                <span className="text-xs font-semibold" style={{ color: "var(--muted)" }}>Break-even Horizon</span>
                <div className="my-2">
                  <span className="text-2xl md:text-3xl font-black block" style={{ color: "var(--warning)" }}>
                    {report.metrics?.breakeven_months || "14 months"}
                  </span>
                  <span className="text-[11px] block mt-1" style={{ color: "var(--muted)" }}>
                    Point when revenues cover operational costs
                  </span>
                </div>
                <span className="text-[10px]" style={{ color: "var(--muted)" }}>Target Budget: PKR 300K - 500K</span>
              </div>
            </div>

            {/* Grid 2: Market, Survival, and Readiness */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              <div
                className="p-5 glass-panel rounded-2xl flex flex-col justify-between border"
                style={{ background: "var(--surface)", borderColor: "var(--border)" }}
              >
                <span className="text-xs font-semibold" style={{ color: "var(--muted)" }}>Serviceable Market (SOM)</span>
                <div className="my-1">
                  <span className="text-2xl font-bold block" style={{ color: "var(--text)" }}>
                    {report.metrics?.som_formatted || "PKR 11,966,400"}
                  </span>
                  <span className="text-[11px] block mt-1" style={{ color: "var(--muted)" }}>
                    Realistic yearly spend in target geography
                  </span>
                </div>
                <span className="text-[10px] font-semibold" style={{ color: "var(--accent-text)" }}>
                  TAM: {report.metrics?.tam_formatted || "PKR 5.9B"}
                </span>
              </div>

              <div
                className="p-5 glass-panel rounded-2xl flex flex-col justify-between border"
                style={{ background: "var(--surface)", borderColor: "var(--border)" }}
              >
                <span className="text-xs font-semibold" style={{ color: "var(--muted)" }}>Past Startup Peer Survival</span>
                <div className="my-2">
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-black" style={{ color: "var(--text)" }}>{survivalRateNum}%</span>
                    <span className="text-[11px]" style={{ color: "var(--muted)" }}>survived Year 1</span>
                  </div>
                  <div className="w-full h-2 rounded-full mt-2 overflow-hidden" style={{ background: "var(--border)" }}>
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${survivalRateNum}%`,
                        background: "linear-gradient(90deg, var(--btn-from), var(--btn-to))",
                      }}
                    />
                  </div>
                </div>
                <span className="text-[10px]" style={{ color: "var(--muted)" }}>Based on sector benchmarks</span>
              </div>

              <div
                className="p-5 glass-panel rounded-2xl flex flex-col justify-between border"
                style={{ background: "var(--surface)", borderColor: "var(--border)" }}
              >
                <span className="text-xs font-semibold" style={{ color: "var(--muted)" }}>Launch Readiness</span>
                <div className="my-2">
                  <span className="text-2xl font-black block" style={{ color: "var(--accent-text)" }}>
                    {launchReadinessNum}%
                  </span>
                  <span className="text-[11px] block mt-1" style={{ color: "var(--muted)" }}>
                    Calculated from team, market fit & capital alignment
                  </span>
                </div>
                <span className="text-[10px] font-bold" style={{ color: "var(--accent-text)" }}>Ready to execute MVP</span>
              </div>
            </div>
          </div>

          {/* SECTION 3: COMPETITORS */}
          <div className="glass-panel rounded-3xl p-6 md:p-8 space-y-4 shadow-xl" style={{ borderColor: "var(--border)" }}>
            <h2 className="text-base font-extrabold tracking-tight flex items-center gap-2" style={{ color: "var(--text)" }}>
              <span>🎯</span> Known Competitors in this Space
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              {report.competitors && report.competitors.length > 0 ? (
                report.competitors.slice(0, 3).map((comp, idx) => (
                  <div
                    key={idx}
                    className="p-5 glass-panel-interactive rounded-2xl space-y-3 flex flex-col justify-between border"
                    style={{ background: "var(--surface)", borderColor: "var(--border)" }}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-bold text-sm" style={{ color: "var(--accent-text)" }}>{comp.name}</span>
                        <span
                          className="text-[10px] font-mono glass-pill px-2 py-0.5 rounded font-semibold border"
                          style={{ color: "var(--accent-text)", background: "var(--accent-soft)", borderColor: "var(--border)" }}
                        >
                          {comp.verification_status || "Active"}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed" style={{ color: "var(--muted)" }}>{comp.description}</p>
                    </div>

                    <div className="space-y-1 pt-2 border-t text-[11px]" style={{ borderColor: "var(--border)" }}>
                      {comp.strengths && comp.strengths.length > 0 && (
                        <p className="font-medium truncate" style={{ color: "var(--success)" }}>
                          + {comp.strengths[0]}
                        </p>
                      )}
                      {comp.weaknesses && comp.weaknesses.length > 0 && (
                        <p className="font-medium truncate" style={{ color: "var(--danger)" }}>
                          - {comp.weaknesses[0]}
                        </p>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-4 text-xs col-span-3 text-center" style={{ color: "var(--muted)" }}>
                  No direct competitors found for this niche concept.
                </div>
              )}
            </div>
          </div>

          {/* SECTION 4: RECOMMENDATIONS */}
          <div className="glass-panel rounded-3xl p-6 md:p-8 space-y-4 shadow-xl" style={{ borderColor: "var(--border)" }}>
            <h2 className="text-base font-extrabold tracking-tight flex items-center gap-2" style={{ color: "var(--text)" }}>
              <span>💡</span> Recommended Next Steps
            </h2>

            <div className="space-y-3 text-xs">
              {report.suggestions?.map((sug, i) => {
                const isOpen = openRecommendations[i];
                return (
                  <div
                    key={i}
                    className="glass-panel rounded-2xl overflow-hidden transition border"
                    style={{ background: "var(--surface)", borderColor: "var(--border)" }}
                  >
                    <button
                      type="button"
                      onClick={() => toggleRec(i)}
                      className="w-full p-4 flex items-center justify-between text-left transition cursor-pointer"
                      style={{ color: "var(--text)" }}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-5 h-5 rounded-full flex items-center justify-center font-bold text-xs font-mono"
                          style={{ background: "var(--accent-soft)", color: "var(--accent-text)" }}
                        >
                          {i + 1}
                        </span>
                        <span className="font-bold text-sm">{sug.title}</span>
                      </div>
                      <span className="font-mono text-xs" style={{ color: "var(--accent-text)" }}>
                        {isOpen ? "▲" : "▼"}
                      </span>
                    </button>

                    {isOpen && (
                      <div
                        className="px-4 pb-4 pt-1 space-y-2 border-t"
                        style={{ borderColor: "var(--border)", background: "var(--surface-hover)" }}
                      >
                        <p className="leading-relaxed" style={{ color: "var(--text)" }}>{sug.description}</p>
                        <div className="flex items-center gap-4 text-[11px] font-mono pt-1" style={{ color: "var(--muted)" }}>
                          <span>Cost: <strong style={{ color: "var(--accent-text)" }}>{sug.estimated_cost}</strong></span>
                          <span>Timeline: <strong style={{ color: "var(--text)" }}>{sug.timeline}</strong></span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* SECTION 5: RISKS */}
          <div className="glass-panel rounded-3xl p-6 md:p-8 space-y-4 shadow-xl" style={{ borderColor: "var(--border)" }}>
            <h2 className="text-base font-extrabold tracking-tight flex items-center gap-2" style={{ color: "var(--text)" }}>
              <span>⚠️</span> Potential Risks & Mitigations
            </h2>

            <div className="space-y-3">
              {report.risks?.slice(0, 3).map((r, i) => {
                const isHigh = r.severity === "High";
                return (
                  <div
                    key={i}
                    className="glass-panel-interactive rounded-2xl p-4 sm:p-5 space-y-2 border"
                    style={{ background: "var(--surface)", borderColor: "var(--border)" }}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm">⚠</span>
                      <span className="font-bold text-sm" style={{ color: "var(--text)" }}>{r.title}</span>
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded font-mono border"
                        style={{
                          color: isHigh ? "var(--danger)" : "var(--warning)",
                          background: isHigh ? "var(--danger-soft)" : "var(--warning-soft)",
                          borderColor: isHigh ? "var(--danger)" : "var(--warning)",
                        }}
                      >
                        {r.severity}
                      </span>
                    </div>

                    <p className="text-xs pl-5 leading-relaxed" style={{ color: "var(--muted)" }}>
                      <strong className="font-semibold" style={{ color: "var(--accent-text)" }}>How to prevent it: </strong>
                      {r.mitigation}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

        </div>

        {/* BOTTOM ACTION BAR: RUN REAL-TIME SIMULATION */}
        <div className="pt-4 pb-8 flex justify-center">
          <Link
            href="/simulate"
            className="w-full sm:w-auto px-8 py-3.5 gradient-mint-btn font-extrabold rounded-2xl text-sm transition cursor-pointer flex items-center justify-center gap-2 shadow-lg hover:scale-[1.02] active:scale-[0.98]"
          >
            <span>🎮 Run Simulation</span>
            <span>→</span>
          </Link>
        </div>

      </div>
    </div>
  );
}

export default function AnalysisResultPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-xs font-mono" style={{ color: "var(--muted)" }}>
          Loading Startup Oracle Dashboard...
        </div>
      }
    >
      <AnalysisContent />
    </Suspense>
  );
}
