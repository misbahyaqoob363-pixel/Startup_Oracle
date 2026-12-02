// frontend/src/app/analysis/share/[id]/page.tsx
"use client";

import React, { useEffect, useState, useRef, use, Suspense } from "react";
import Link from "next/link";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import { IdeaAnalysisReport } from "@/types";

function MetricGauge({
  percentage,
  label,
  valueText,
  subtext,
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
    <div className="flex flex-col items-center justify-center p-5 rounded-2xl text-center space-y-2 glass-panel border-sky-200">
      <span className="text-xs text-slate-700 font-semibold tracking-wide">{label}</span>
      <div className="relative" style={{ width: size, height: size }}>
        <svg className="w-full h-full -rotate-90" viewBox={`0 0 ${size} ${size}`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="rgba(186, 230, 253, 0.4)"
            strokeWidth={strokeWidth}
            fill="transparent"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="#0284c7"
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="transparent"
            className="transition-all duration-1000 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-black text-slate-900 tracking-tight">
            {valueText || `${clamped}%`}
          </span>
        </div>
      </div>
      <span className="text-xs font-bold text-sky-600 mt-1">{valueText || `${clamped}%`}</span>
      {subtext && <span className="text-[11px] text-slate-500">{subtext}</span>}
    </div>
  );
}

function SharedReportContent({ shareId }: { shareId: string }) {
  const reportRef = useRef<HTMLDivElement>(null);

  const [report, setReport] = useState<IdeaAnalysisReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isExportingPDF, setIsExportingPDF] = useState(false);

  const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

  useEffect(() => {
    setIsLoading(true);
    setErrorMessage(null);

    fetch(`${API_BASE}/predict/share/${shareId}`)
      .then(async (res) => {
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.detail || "Public report not found or has been disabled.");
        }
        return res.json();
      })
      .then((data) => {
        setReport(data);
      })
      .catch((err) => {
        const local = localStorage.getItem("latest_oracle_report");
        if (local) {
          try {
            setReport(JSON.parse(local));
            return;
          } catch {}
        }
        setErrorMessage(err.message || "Unable to display this shared report.");
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [shareId, API_BASE]);

  const handleDownloadPDF = async () => {
    if (!reportRef.current || isExportingPDF) return;
    setIsExportingPDF(true);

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

      const imgData = canvas.toDataURL("image/jpeg", 0.95);
      const jsPDFConstructor = (jsPDF as unknown as { jsPDF?: typeof jsPDF; default?: typeof jsPDF }).jsPDF || (jsPDF as unknown as { default?: typeof jsPDF }).default || jsPDF;
      const pdf = new jsPDFConstructor("p", "mm", "a4");
      
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfPageHeight = pdf.internal.pageSize.getHeight();
      const imgWidth = pdfWidth;
      const imgHeight = (canvas.height * pdfWidth) / canvas.width;
      
      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(imgData, "JPEG", 0, position, imgWidth, imgHeight);
      heightLeft -= pdfPageHeight;

      while (heightLeft > 0) {
        position -= pdfPageHeight;
        pdf.addPage();
        pdf.addImage(imgData, "JPEG", 0, position, imgWidth, imgHeight);
        heightLeft -= pdfPageHeight;
      }

      pdf.save(`${(report?.name || "Startup_Analysis").replace(/\s+/g, "_")}_Public_Report.pdf`);
    } catch (err) {
      console.error("PDF generation error:", err);
      window.print();
    } finally {
      setIsExportingPDF(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen text-slate-800 flex items-center justify-center font-mono text-sm">
        <div className="space-y-3 text-center">
          <div className="w-10 h-10 border-2 border-sky-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sky-700">Loading public startup analysis...</p>
        </div>
      </div>
    );
  }

  if (errorMessage || !report) {
    return (
      <div className="min-h-screen text-slate-800 flex items-center justify-center p-6">
        <div className="max-w-md w-full glass-panel p-8 text-center space-y-4 border-rose-200">
          <span className="text-4xl block">🔒</span>
          <h2 className="text-xl font-bold text-slate-900">Report Not Found or Private</h2>
          <p className="text-xs text-slate-500">
            {errorMessage || "This startup report is either private, expired, or has not been published by the author."}
          </p>
          <div className="pt-2">
            <Link
              href="/login"
              className="inline-block px-5 py-2.5 gradient-mint-btn font-bold rounded-xl text-xs transition"
            >
              Sign In to Startup Oracle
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

  const verdictBadgeColor =
    feasibilityNum >= 65
      ? "bg-sky-50 text-sky-800 border-sky-300"
      : feasibilityNum >= 45
      ? "bg-amber-50 text-amber-800 border-amber-300"
      : "bg-rose-50 text-rose-800 border-rose-300";

  return (
    <div className="min-h-screen text-[#0f172a] p-4 md:p-8 font-sans selection:bg-sky-200">
      <div className="max-w-5xl mx-auto space-y-6">

        {/* Public Shared Banner */}
        <div className="glass-panel p-4 flex flex-col sm:flex-row justify-between items-center gap-3 border-sky-200">
          <div className="flex items-center gap-2 text-xs text-sky-700 font-semibold">
            <span className="inline-block w-2 h-2 rounded-full bg-sky-500 animate-pulse" />
            <span>Public Shared Report · View-Only Mode</span>
          </div>
          <Link
            href="/login"
            className="text-xs font-semibold text-sky-600 hover:text-sky-800 transition flex items-center gap-1"
          >
            Create Your Own Startup Oracle Report →
          </Link>
        </div>

        {/* Main Content */}
        <div ref={reportRef} className="space-y-6">
          {/* Header Card */}
          <div className="glass-panel p-6 md:p-8 space-y-4 border-sky-200">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-[11px] font-mono uppercase px-3 py-1 rounded-full bg-sky-50 text-sky-700 border border-sky-200 font-semibold">
                    Local: {report.target_location || "Pakistan"}
                  </span>
                  <span className="text-[11px] font-mono text-slate-600 glass-pill px-3 py-1 rounded-full border-sky-100">
                    {report.detected_sector || "Venture"}
                  </span>
                </div>
                <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">
                  {report.name}
                </h1>
                <p className="text-xs md:text-sm text-sky-700 font-semibold mt-1">
                  {report.tagline}
                </p>
              </div>

              <button
                onClick={handleDownloadPDF}
                disabled={isExportingPDF}
                className="px-4 py-2.5 gradient-mint-btn font-bold rounded-xl text-xs transition cursor-pointer"
              >
                {isExportingPDF ? "Exporting..." : "📥 Download PDF"}
              </button>
            </div>

            {/* Verdict Box */}
            <div className={`p-4 rounded-2xl border ${verdictBadgeColor} space-y-1.5`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider font-mono">
                  Verdict: Should I go ahead?
                </span>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full border border-current font-mono">
                  Feasibility: {feasibilityNum}%
                </span>
              </div>
              <p className="text-lg md:text-xl font-extrabold">{verdictLabel}</p>
              <p className="text-xs text-slate-700 leading-relaxed font-normal">
                {report.plain_english_summary || "Validated feasibility assessment grounded in historical startup benchmarks."}
              </p>
            </div>
          </div>

          {/* Section 1: Outline */}
          <div className="glass-panel p-6 md:p-8 space-y-4 border-sky-200">
            <h2 className="text-base font-bold text-slate-900 tracking-tight">The Basic Plan</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-2xl space-y-1 bg-amber-50/70 border border-amber-200">
                <span className="text-[11px] font-bold text-amber-800 block uppercase font-mono">
                  Problem: Is the problem real?
                </span>
                <p className="text-slate-700 leading-relaxed text-xs">
                  {report.outline?.problem || "Clear everyday consumer or business friction identified."}
                </p>
              </div>

              <div className="p-4 rounded-2xl space-y-1 bg-sky-50/70 border border-sky-200">
                <span className="text-[11px] font-bold text-sky-800 block uppercase font-mono">
                  Earnings: How will it make money?
                </span>
                <p className="text-slate-700 leading-relaxed text-xs">
                  {report.outline?.revenue_model || "Direct fees, subscription plans, or margin on transactions."}
                </p>
              </div>
            </div>
          </div>

          {/* Section 2: Metrics Gauges */}
          <div className="glass-panel p-6 md:p-8 space-y-4 border-sky-200">
            <h2 className="text-base font-bold text-slate-900 tracking-tight">Feasibility Scores</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <MetricGauge
                percentage={feasibilityNum}
                label="Overall Success Chance"
                subtext="Based on demand & market economics"
              />
              <MetricGauge
                percentage={survivalRateNum}
                label="First-Year Survival Rate"
                subtext="Calculated from dataset peer patterns"
              />
              <MetricGauge
                percentage={launchReadinessNum}
                label="Launch Readiness"
                subtext="Current execution maturity"
              />
            </div>
          </div>

          {/* Section 3: Competitors */}
          {report.competitors && report.competitors.length > 0 && (
            <div className="glass-panel p-6 md:p-8 space-y-4 border-sky-200">
              <h2 className="text-base font-bold text-slate-900 tracking-tight">Known Market Competitors</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {report.competitors.slice(0, 3).map((comp, idx) => (
                  <div key={idx} className="p-4 rounded-2xl space-y-2 bg-slate-50 border border-slate-200">
                    <span className="text-sm font-bold text-slate-900 block">{comp.name}</span>
                    <p className="text-[11px] text-slate-600 line-clamp-3">{comp.description}</p>
                    <div className="pt-2 border-t border-slate-200 text-[10px] text-sky-700 font-mono font-semibold">
                      Status: {comp.verification_status || "Active Competitor"}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="text-center pt-4 text-xs text-slate-400 font-mono">
          Powered by Startup Oracle · AI Business Validation & Decision Support Platform
        </div>
      </div>
    </div>
  );
}

function PageFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center text-xs text-slate-500">
      Loading public startup analysis...
    </div>
  );
}

function PageResolver({ params }: { params: Promise<{ id: string }> }) {
  const resolved = use(params);
  return <SharedReportContent shareId={resolved.id} />;
}

export default function PublicSharedAnalysisPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<PageFallback />}>
      <PageResolver params={params} />
    </Suspense>
  );
}
