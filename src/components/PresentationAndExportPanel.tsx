"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Download,
  FileImage,
  Loader2,
  Trash2,
  Type,
  Upload,
} from "lucide-react";
import type {
  CustomFont,
  DraftDocument,
  ExportPageLayout,
  ExportValidationIssue,
  MediaAsset,
  PresentationSettings,
} from "@/types/seeding";
import { BUILTIN_FONT_OPTIONS, DEFAULT_FONT_FAMILY } from "@/lib/defaults";
import { getFrameMetrics } from "@/lib/frame-metrics";
import {
  renderPageElementToPng,
  triggerDataUrlDownload,
  validateMessagesForExport,
  type ExportedPngResult,
} from "@/lib/export-png";

interface PresentationAndExportPanelProps {
  draft: DraftDocument;
  pages: ExportPageLayout[];
  assetsMap: Map<string, MediaAsset>;
  customFonts: CustomFont[];
  exportRefs: React.MutableRefObject<Record<number, HTMLDivElement | null>>;
  onUpdatePresentation: (patch: Partial<PresentationSettings>) => void;
  onUploadCustomFont: (file: File, targetFontName?: string) => Promise<void>;
  onDeleteCustomFont: (fontId: string) => Promise<void>;
}

export function PresentationAndExportPanel({
  draft,
  pages,
  assetsMap,
  customFonts,
  exportRefs,
  onUpdatePresentation,
  onUploadCustomFont,
  onDeleteCustomFont,
}: PresentationAndExportPanelProps) {
  const [isExporting, setIsExporting] = useState(false);
  const [exportIssues, setExportIssues] = useState<ExportValidationIssue[]>([]);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportedFiles, setExportedFiles] = useState<ExportedPngResult[]>([]);

  useEffect(() => {
    setExportIssues([]);
    setExportError(null);
  }, [draft.messages, assetsMap]);

  const { presentation } = draft;
  const metrics = getFrameMetrics(
    presentation.exportMode,
    presentation.fontSize
  );
  const sizeLabel = `${metrics.pageWidth} × ${metrics.pageHeight} px`;
  const modeLabel =
    presentation.exportMode === "double"
      ? "Hai khung cạnh nhau"
      : "Một khung dọc";

  const baseSlug =
    draft.product.productName.trim() ||
    draft.product.freeformDescription
      .trim()
      .split(/[\r\n,.]/)[0]
      ?.slice(0, 40) ||
    draft.name.trim() ||
    "hoi-thoai-seeding";

  const handleExportAll = async () => {
    setExportIssues([]);
    setExportError(null);

    const issues = validateMessagesForExport(draft.messages, assetsMap);
    if (issues.length > 0) {
      setExportIssues(issues);
      return;
    }

    setIsExporting(true);
    try {
      const results: ExportedPngResult[] = [];
      for (const page of pages) {
        const node = exportRefs.current[page.pageIndex];
        if (!node) {
          throw new Error(
            `Không tìm thấy khung xuất trang ${page.pageIndex + 1}.`
          );
        }
        const png = await renderPageElementToPng(
          node,
          presentation.exportMode,
          baseSlug,
          page.pageIndex
        );
        results.push(png);
      }

      setExportedFiles(results);
      for (let i = 0; i < results.length; i++) {
        triggerDataUrlDownload(results[i].dataUrl, results[i].filename);
        if (i < results.length - 1) {
          await new Promise((r) => setTimeout(r, 150));
        }
      }
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : "Không thể xuất PNG lúc này. Vui lòng kiểm tra ảnh và thử lại."
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportSinglePage = async (pageIndex: number) => {
    setExportIssues([]);
    setExportError(null);

    const issues = validateMessagesForExport(draft.messages, assetsMap);
    if (issues.length > 0) {
      setExportIssues(issues);
      return;
    }

    const node = exportRefs.current[pageIndex];
    if (!node) return;
    setIsExporting(true);
    try {
      const png = await renderPageElementToPng(
        node,
        presentation.exportMode,
        baseSlug,
        pageIndex
      );
      setExportedFiles((prev) => {
        const without = prev.filter((item) => item.pageIndex !== pageIndex);
        return [...without, png].sort((a, b) => a.pageIndex - b.pageIndex);
      });
      triggerDataUrlDownload(png.dataUrl, png.filename);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : "Lỗi xuất PNG trang này."
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Trình bày & Xuất ảnh PNG
          </h3>
          <p className="text-xs text-slate-500">
            {modeLabel} • {sizeLabel} • {pages.length} ảnh sẽ xuất
          </p>
        </div>

        <button
          type="button"
          data-testid="export-png-button"
          disabled={isExporting}
          onClick={() => void handleExportAll()}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
        >
          {isExporting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Đang tải bộ ảnh...
            </>
          ) : (
            <>
              <Download className="h-4 w-4" />
              Tải bộ ảnh feedback ({sizeLabel} • {pages.length} ảnh)
            </>
          )}
        </button>
      </div>

      {/* Chế độ xuất khung */}
      <div>
        <span className="mb-1.5 block text-xs font-semibold text-slate-700">
          Chế độ xuất khung
        </span>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => onUpdatePresentation({ exportMode: "double" })}
            className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
              presentation.exportMode === "double"
                ? "border-sky-600 bg-sky-50 font-semibold text-sky-900 ring-1 ring-sky-500"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <div>Hai khung cạnh nhau (ghép 2 khung dọc)</div>
            <div className="text-[11px] font-normal text-slate-500">
              PNG 2160 × 1920 px
            </div>
          </button>
          <button
            type="button"
            onClick={() => onUpdatePresentation({ exportMode: "single" })}
            className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
              presentation.exportMode === "single"
                ? "border-sky-600 bg-sky-50 font-semibold text-sky-900 ring-1 ring-sky-500"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <div>Một khung dọc</div>
            <div className="text-[11px] font-normal text-slate-500">
              PNG dọc 1080 × 1920 px
            </div>
          </button>
        </div>
      </div>

      {/* Font size & Font family */}
      <div className="space-y-3 border-t border-slate-100 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <label
              htmlFor="font-size-range"
              className="text-xs font-semibold text-slate-700"
            >
              Cỡ chữ toàn ảnh ({presentation.fontSize}px)
            </label>
            <input
              id="font-size-range"
              type="range"
              min={16}
              max={30}
              value={presentation.fontSize}
              onChange={(e) =>
                onUpdatePresentation({ fontSize: Number(e.target.value) })
              }
              className="w-36 accent-sky-600"
            />
          </div>
          <span className="text-[11px] text-slate-500">
            Thay đổi cả nội dung, tiêu đề và icon trên ảnh
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor="font-family-select"
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700"
            >
              <Type className="h-3.5 w-3.5 text-sky-600" />
              Font chữ:
            </label>
            <select
              id="font-family-select"
              aria-label="Chọn font chữ"
              value={presentation.fontFamily || DEFAULT_FONT_FAMILY}
              onChange={(e) =>
                onUpdatePresentation({ fontFamily: e.target.value })
              }
              className="min-w-[200px] flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 outline-none focus:border-sky-500"
            >
              <optgroup label="Font có sẵn (hỗ trợ tiếng Việt)">
                {BUILTIN_FONT_OPTIONS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </optgroup>
              {customFonts.length > 0 && (
                <optgroup label="Font người dùng tải lên">
                  {customFonts.map((f) => (
                    <option key={f.id} value={f.name}>
                      {f.name} ({f.fileName})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100">
              <Upload className="h-3.5 w-3.5" />
              {customFonts.some((f) => f.name === presentation.fontFamily)
                ? "Cập nhật font"
                : "Tải font lên"}
              <input
                id="custom-font-upload-input"
                type="file"
                accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const activeCustom = customFonts.find(
                      (f) => f.name === presentation.fontFamily
                    );
                    void onUploadCustomFont(file, activeCustom?.name);
                  }
                  e.target.value = "";
                }}
              />
            </label>

            {(() => {
              const activeCustom = customFonts.find(
                (f) => f.name === presentation.fontFamily
              );
              if (!activeCustom) return null;
              return (
                <button
                  type="button"
                  onClick={() => void onDeleteCustomFont(activeCustom.id)}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Xóa font
                </button>
              );
            })()}
          </div>
          <p className="text-[11px] text-slate-500">
            Chọn font có sẵn hoặc tải lên / cập nhật tệp <code className="rounded bg-slate-100 px-1">.ttf, .otf, .woff, .woff2</code> (tự lưu trên trình duyệt của bạn).
          </p>
        </div>
      </div>

      {/* Tải từng ảnh theo thứ tự */}
      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        <span className="text-xs font-semibold text-slate-600">
          Tải từng ảnh:
        </span>
        {pages.map((p) => (
          <button
            key={p.pageIndex}
            type="button"
            disabled={isExporting}
            onClick={() => void handleExportSinglePage(p.pageIndex)}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" /> Tải ảnh #{p.pageIndex + 1}
          </button>
        ))}
      </div>

      {/* Validation Errors */}
      {exportIssues.length > 0 && (
        <div
          data-testid="export-validation-errors"
          className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
        >
          <div className="mb-1 flex items-center gap-1.5 font-bold text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            Cần xử lý trước khi xuất PNG:
          </div>
          <ul className="list-disc space-y-1 pl-5">
            {exportIssues.map((issue, idx) => (
              <li key={`${issue.messageId}-${idx}`}>{issue.reason}</li>
            ))}
          </ul>
        </div>
      )}

      {exportError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          {exportError}
        </div>
      )}

      {exportedFiles.length > 0 && (
        <div
          data-testid="exported-files-list"
          className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3"
        >
          <p className="mb-2 text-xs font-bold text-emerald-900">
            Đã tạo {exportedFiles.length} tệp PNG (từ bản chỉnh mới nhất):
          </p>
          <div className="flex flex-wrap gap-2">
            {exportedFiles.map((file) => (
              <a
                key={file.filename}
                href={file.dataUrl}
                download={file.filename}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100"
              >
                <FileImage className="h-3.5 w-3.5" />
                {file.filename} ({file.width}×{file.height})
              </a>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
