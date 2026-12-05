import { toPng } from "html-to-image";
import type {
  ChatMessage,
  ExportMode,
  ExportValidationIssue,
  MediaAsset,
} from "@/types/seeding";
import { slugifyVietnamese } from "@/lib/defaults";
import { getFrameMetrics } from "@/lib/frame-metrics";

export interface ExportedPngResult {
  pageIndex: number;
  filename: string;
  dataUrl: string;
  width: number;
  height: number;
}

export function validateMessagesForExport(
  messages: ChatMessage[],
  assetsMap: Map<string, MediaAsset>
): ExportValidationIssue[] {
  const issues: ExportValidationIssue[] = [];

  messages.forEach((msg, index) => {
    const rowNumber = index + 1;
    if (msg.kind === "text") return;

    if (msg.images.length === 0) {
      issues.push({
        messageIndex: rowNumber,
        messageId: msg.id,
        reason: `Dòng ${rowNumber} đang ở loại "${msg.kind === "album" ? "Album" : "Ảnh"}" nhưng chưa có ô ảnh nào. Hãy thêm ảnh, đổi sang "Chữ" hoặc xóa dòng.`,
      });
      return;
    }

    msg.images.forEach((slot, slotIdx) => {
      if (!slot.assetId) {
        issues.push({
          messageIndex: rowNumber,
          messageId: msg.id,
          reason: `Dòng ${rowNumber} (ảnh #${slotIdx + 1}) chưa chọn tệp cho ô chờ "${slot.placeholderText || "Chọn ảnh"}". Hãy chọn ảnh, đổi loại tin hoặc xóa dòng trước khi xuất.`,
        });
        return;
      }
      const asset = assetsMap.get(slot.assetId);
      if (!asset || !asset.dataUrl) {
        issues.push({
          messageIndex: rowNumber,
          messageId: msg.id,
          reason: `Dòng ${rowNumber} (ảnh #${slotIdx + 1}) có tệp ảnh bị thiếu hoặc hỏng. Vui lòng thay ảnh khác.`,
        });
      }
    });
  });

  return issues;
}

async function waitForImagesInElement(element: HTMLElement): Promise<void> {
  const imgs = Array.from(element.querySelectorAll("img"));
  await Promise.all(
    imgs.map(
      (img) =>
        new Promise<void>((resolve, reject) => {
          if (img.complete) {
            if (img.naturalWidth > 0) {
              if (typeof img.decode === "function") {
                img.decode().then(resolve).catch(resolve);
              } else {
                resolve();
              }
            } else {
              reject(new Error("Có ảnh không tải được trong khung xem trước."));
            }
            return;
          }
          const onLoad = () => {
            cleanup();
            if (typeof img.decode === "function") {
              img.decode().then(resolve).catch(resolve);
            } else {
              resolve();
            }
          };
          const onError = () => {
            cleanup();
            reject(new Error("Có ảnh bị hỏng khi chuẩn bị xuất PNG."));
          };
          const cleanup = () => {
            img.removeEventListener("load", onLoad);
            img.removeEventListener("error", onError);
          };
          img.addEventListener("load", onLoad);
          img.addEventListener("error", onError);
        })
    )
  );
}

export async function renderPageElementToPng(
  element: HTMLElement,
  mode: ExportMode,
  baseSlug: string,
  pageIndex: number
): Promise<ExportedPngResult> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }
  await waitForImagesInElement(element);

  const metrics = getFrameMetrics(mode, 22);
  const width = metrics.pageWidth;
  const height = metrics.pageHeight;

  const dataUrl = await toPng(element, {
    width,
    height,
    pixelRatio: 1,
    skipAutoScale: true,
    cacheBust: false,
    style: {
      transform: "none",
      transformOrigin: "top left",
      margin: "0",
    },
  });

  const slug = slugifyVietnamese(baseSlug);
  const seq = String(pageIndex + 1).padStart(2, "0");

  return {
    pageIndex,
    filename: `${slug}-${seq}.png`,
    dataUrl,
    width,
    height,
  };
}

export function triggerDataUrlDownload(dataUrl: string, filename: string): void {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
