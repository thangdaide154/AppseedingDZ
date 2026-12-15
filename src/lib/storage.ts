import type { CustomFont, DraftDocument, MediaAsset } from "@/types/seeding";
import { createId } from "@/lib/defaults";

const DB_NAME = "seeding_chat_studio_db";
const DB_VERSION = 2;
const STORE_DRAFTS = "drafts";
const STORE_ASSETS = "assets";
const STORE_META = "meta";
const STORE_FONTS = "fonts";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("Trình duyệt không hỗ trợ IndexedDB."));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
        db.createObjectStore(STORE_DRAFTS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_ASSETS)) {
        db.createObjectStore(STORE_ASSETS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(STORE_FONTS)) {
        db.createObjectStore(STORE_FONTS, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Không thể mở IndexedDB."));
  });
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDatabase().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error("Lỗi truy vấn IndexedDB."));
        tx.oncomplete = () => db.close();
        tx.onerror = () => db.close();
      })
  );
}

export async function loadAllDrafts(): Promise<DraftDocument[]> {
  const drafts = await runTx<DraftDocument[]>(STORE_DRAFTS, "readonly", (store) =>
    store.getAll()
  );
  return [...drafts].sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveDraft(draft: DraftDocument): Promise<void> {
  await runTx(STORE_DRAFTS, "readwrite", (store) => store.put(draft));
}

export async function deleteDraftFromDb(id: string): Promise<void> {
  await runTx(STORE_DRAFTS, "readwrite", (store) => store.delete(id));
}

export async function getActiveDraftId(): Promise<string | null> {
  const row = await runTx<{ key: string; value: string } | undefined>(
    STORE_META,
    "readonly",
    (store) => store.get("activeDraftId")
  );
  return row?.value ?? null;
}

export async function setActiveDraftId(id: string): Promise<void> {
  await runTx(STORE_META, "readwrite", (store) =>
    store.put({ key: "activeDraftId", value: id })
  );
}

export async function loadAllAssets(): Promise<MediaAsset[]> {
  const assets = await runTx<MediaAsset[]>(STORE_ASSETS, "readonly", (store) =>
    store.getAll()
  );
  return [...assets].sort((a, b) => a.createdAt - b.createdAt);
}

export async function saveAsset(asset: MediaAsset): Promise<void> {
  await runTx(STORE_ASSETS, "readwrite", (store) => store.put(asset));
}

export async function deleteAssetFromDb(id: string): Promise<void> {
  await runTx(STORE_ASSETS, "readwrite", (store) => store.delete(id));
}

export async function loadAllCustomFonts(): Promise<CustomFont[]> {
  const fonts = await runTx<CustomFont[]>(STORE_FONTS, "readonly", (store) =>
    store.getAll()
  );
  return [...fonts].sort((a, b) => a.createdAt - b.createdAt);
}

export async function saveCustomFont(font: CustomFont): Promise<void> {
  await runTx(STORE_FONTS, "readwrite", (store) => store.put(font));
}

export async function deleteCustomFontFromDb(id: string): Promise<void> {
  await runTx(STORE_FONTS, "readwrite", (store) => store.delete(id));
}

function getFontMimeType(fileName: string, rawType: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".woff2")) return "font/woff2";
  if (lower.endsWith(".woff")) return "font/woff";
  if (lower.endsWith(".otf")) return "font/otf";
  if (lower.endsWith(".ttf")) return "font/ttf";
  return rawType || "font/ttf";
}

export async function readFontFileAsCustomFont(
  file: File,
  preferredName?: string
): Promise<{ name: string; fileName: string; dataUrl: string }> {
  const rawDataUrl = await readFileAsDataUrl(file);
  const mime = getFontMimeType(file.name, file.type);
  const base64Idx = rawDataUrl.indexOf(";base64,");
  const dataUrl =
    base64Idx !== -1
      ? `data:${mime}${rawDataUrl.slice(base64Idx)}`
      : rawDataUrl;

  const derivedName = file.name
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return {
    name: (preferredName ?? derivedName).trim() || "Custom Font",
    fileName: file.name,
    dataUrl,
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Không đọc được tệp ảnh."));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error("Lỗi đọc tệp ảnh."));
    reader.readAsDataURL(file);
  });
}

function getImageDimensions(
  dataUrl: string
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () =>
      resolve({
        width: img.naturalWidth || 1,
        height: img.naturalHeight || 1,
      });
    img.onerror = () => reject(new Error("Tệp không phải ảnh hợp lệ hoặc bị hỏng."));
    img.src = dataUrl;
  });
}

export async function readFileAsMediaAsset(
  file: File,
  label?: string
): Promise<MediaAsset> {
  const dataUrl = await readFileAsDataUrl(file);
  const { width, height } = await getImageDimensions(dataUrl);
  const baseName = file.name.replace(/\.[^.]+$/, "");
  return {
    id: createId("img"),
    name: file.name,
    mimeType: file.type || "image/png",
    label: (label ?? baseName).trim() || file.name,
    dataUrl,
    width,
    height,
    createdAt: Date.now(),
  };
}

export async function readCompressedImageDataUrl(
  file: File,
  maxSide = 1600
): Promise<string> {
  const dataUrl = await readFileAsDataUrl(file);
  const { width, height } = await getImageDimensions(dataUrl);
  if (typeof document === "undefined") return dataUrl;

  const scale =
    Math.max(width, height) > maxSide ? maxSide / Math.max(width, height) : 1;
  const targetW = Math.max(1, Math.round(width * scale));
  const targetH = Math.max(1, Math.round(height * scale));

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL("image/jpeg", 0.88));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}
