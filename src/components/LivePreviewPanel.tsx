"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type {
  DraftDocument,
  ExportPageLayout,
  MediaAsset,
} from "@/types/seeding";
import { getFrameMetrics } from "@/lib/frame-metrics";
import { ExportPageCanvas } from "@/components/ChatFrameView";

interface LivePreviewPanelProps {
  draft: DraftDocument;
  pages: ExportPageLayout[];
  assetsMap: Map<string, MediaAsset>;
}

export function LivePreviewPanel({
  draft,
  pages,
  assetsMap,
}: LivePreviewPanelProps) {
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [containerWidth, setContainerWidth] = useState(480);
  const previewWrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = previewWrapperRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const updateWidth = () => {
      const style = window.getComputedStyle(el);
      const padX =
        (parseFloat(style.paddingLeft) || 0) +
        (parseFloat(style.paddingRight) || 0);
      const w = Math.floor(el.clientWidth - padX);
      if (w > 0) setContainerWidth(w);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setActivePageIndex(0);
  }, [draft.presentation.exportMode]);

  useEffect(() => {
    if (activePageIndex >= pages.length) {
      setActivePageIndex(Math.max(0, pages.length - 1));
    }
  }, [activePageIndex, pages.length]);

  const metrics = getFrameMetrics(
    draft.presentation.exportMode,
    draft.presentation.fontSize
  );
  const scale = Math.min(1, Math.max(0.15, containerWidth / metrics.pageWidth));
  const scaledWidth = Math.floor(metrics.pageWidth * scale);
  const scaledHeight = Math.floor(metrics.pageHeight * scale);
  const currentPage = pages[activePageIndex] ?? pages[0];

  return (
    <div className="space-y-3">
      {/* Slim Visual Preview Header & Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-xs">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Xem trước trực quan
          </h3>
          <p className="text-[11px] text-slate-500">
            {metrics.pageWidth} × {metrics.pageHeight} px • Ảnh{" "}
            {activePageIndex + 1} / {pages.length}
          </p>
        </div>

        <div
          data-testid="preview-page-pills"
          className="flex flex-wrap items-center gap-1"
        >
          <button
            type="button"
            disabled={activePageIndex === 0}
            onClick={() => setActivePageIndex((i) => Math.max(0, i - 1))}
            aria-label="Trang trước"
            className="inline-flex items-center rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>

          {pages.map((p) => (
            <button
              key={p.pageIndex}
              type="button"
              onClick={() => setActivePageIndex(p.pageIndex)}
              className={`h-7 min-w-7 rounded-lg px-2 text-xs font-bold transition ${
                p.pageIndex === activePageIndex
                  ? "bg-sky-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {p.pageIndex + 1}
            </button>
          ))}

          <button
            type="button"
            disabled={activePageIndex >= pages.length - 1}
            onClick={() =>
              setActivePageIndex((i) => Math.min(pages.length - 1, i + 1))
            }
            aria-label="Trang sau"
            className="inline-flex items-center rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Pure Scaled Preview Canvas */}
      <div
        ref={previewWrapperRef}
        data-testid="live-preview-wrapper"
        className="w-full overflow-hidden rounded-2xl border border-slate-300 bg-slate-200/70 p-3 shadow-inner"
      >
        <div
          className="mx-auto overflow-hidden rounded-xl shadow-md"
          style={{
            width: `${scaledWidth}px`,
            height: `${scaledHeight}px`,
          }}
        >
          <div
            style={{
              width: `${metrics.pageWidth}px`,
              height: `${metrics.pageHeight}px`,
              transform: `scale(${scale})`,
              transformOrigin: "top left",
            }}
          >
            {currentPage && (
              <ExportPageCanvas
                page={currentPage}
                conversation={draft.conversation}
                presentation={draft.presentation}
                assetsMap={assetsMap}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
