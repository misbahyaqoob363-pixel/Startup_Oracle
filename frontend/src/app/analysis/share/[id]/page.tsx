"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { EmptyState, Icon, Logo } from "@/components/ui";
import ReportView from "@/components/report/ReportView";
import type { IdeaAnalysisReport } from "@/types";

export default function SharedReportPage() {
  const params = useParams<{ id: string }>();
  const shareId = params?.id;
  const [report, setReport] = useState<IdeaAnalysisReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!shareId) return;
    api<IdeaAnalysisReport>(`/predict/share/${encodeURIComponent(shareId)}`)
      .then((r) => {
        setReport(r);
        document.title = `${r.name} · Startup Oracle`;
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : "This report couldn't be loaded."));
  }, [shareId]);

  return (
    <div className="min-h-screen">
      <div className="no-print sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
        <div className="page flex items-center justify-between py-3">
          <Link href="/login" className="flex items-center gap-2.5">
            <Logo size={26} />
            <span className="text-[14px] font-semibold text-ink">Startup Oracle</span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="hidden text-[12.5px] text-ink-3 sm:inline">Shared, read-only report</span>
            <Link href="/login" className="btn btn-primary btn-sm">
              Analyse your own idea <Icon name="arrowRight" size={14} />
            </Link>
          </div>
        </div>
      </div>

      {error ? (
        <main className="mx-auto max-w-xl px-5 py-24">
          <EmptyState icon="link" title="Link unavailable" description={error} action={<Link href="/login" className="btn btn-secondary">Go to Startup Oracle</Link>} />
        </main>
      ) : !report ? (
        <div className="page space-y-4 py-10">
          <div className="skeleton h-16 w-2/3" />
          <div className="skeleton h-48" />
        </div>
      ) : (
        <ReportView
          report={report}
          readOnly
          actions={
            <button className="btn btn-secondary" onClick={() => window.print()}>
              <Icon name="download" size={16} /> PDF
            </button>
          }
        />
      )}
    </div>
  );
}
