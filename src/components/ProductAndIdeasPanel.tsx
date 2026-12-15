"use client";

import React from "react";
import {
  AlertCircle,
  Check,
  ImagePlus,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { readCompressedImageDataUrl } from "@/lib/storage";
import type {
  ConversationSettings,
  CustomerGender,
  DraftDocument,
  MediaAsset,
  ProductInfo,
} from "@/types/seeding";
import {
  CUSTOMER_GENDER_OPTIONS,
  getInitials,
  hasProductRequirements,
  REALISM_OPTIONS,
  SEEDING_TYPES,
} from "@/lib/defaults";

interface ProductAndIdeasPanelProps {
  draft: DraftDocument;
  assetsMap: Map<string, MediaAsset>;
  aiConfigured: boolean;
  aiModel: string;
  isGeneratingDialogue: boolean;
  dialogueError: string | null;
  onUpdateProduct: (patch: Partial<ProductInfo>) => void;
  onUpdateSeedingType: (seedingType: string) => void;
  onUpdateDesiredOutline: (desiredOutline: string) => void;
  onUpdateReferenceImage: (referenceImageDataUrl?: string) => void;
  onToggleRealismOption: (option: string) => void;
  onUpdateDraftName: (name: string) => void;
  onUpdateConversation: (patch: Partial<ConversationSettings>) => void;
  onUploadAvatar: (side: "customer" | "shop", file: File) => Promise<void>;
  onUpdateMessageCount: (count: number) => void;
  onGenerateDialogue: () => void;
}

export function ProductAndIdeasPanel({
  draft,
  assetsMap,
  aiConfigured,
  aiModel,
  isGeneratingDialogue,
  dialogueError,
  onUpdateProduct,
  onUpdateSeedingType,
  onUpdateDesiredOutline,
  onUpdateReferenceImage,
  onToggleRealismOption,
  onUpdateDraftName,
  onUpdateConversation,
  onUploadAvatar,
  onUpdateMessageCount,
  onGenerateDialogue,
}: ProductAndIdeasPanelProps) {
  const { product, conversation } = draft;
  const hasReferenceImage = Boolean(draft.referenceImageDataUrl);
  const canGenerateDialogue =
    (hasProductRequirements(product) && draft.seedingType.trim().length > 0) ||
    hasReferenceImage;

  const handleReferenceFile = async (file: File) => {
    if (!file.type.startsWith("image/")) return;
    try {
      const dataUrl = await readCompressedImageDataUrl(file, 2400);
      onUpdateReferenceImage(dataUrl);
    } catch {
      // Ignore corrupt image file
    }
  };

  const [messageCountInput, setMessageCountInput] = React.useState(
    String(draft.messageCount)
  );
  const isMessageCountFocusedRef = React.useRef(false);

  React.useEffect(() => {
    if (!isMessageCountFocusedRef.current) {
      setMessageCountInput(String(draft.messageCount));
    }
  }, [draft.id, draft.messageCount]);

  const customerAvatar = conversation.customerAvatarId
    ? assetsMap.get(conversation.customerAvatarId)
    : undefined;

  return (
    <div className="space-y-4">
      {!aiConfigured && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">
                Chưa cấu hình OpenAI API Key (OPENAI_API_KEY)
              </p>
              <p className="mt-0.5 text-amber-800">
                Thêm <code className="rounded bg-amber-100 px-1 font-mono">OPENAI_API_KEY</code> vào{" "}
                <code className="rounded bg-amber-100 px-1 font-mono">.env.local</code>{" "}
                (tùy chọn <code className="rounded bg-amber-100 px-1 font-mono">OPENAI_MODEL={aiModel}</code>) để dùng AI. Chỉnh sửa tay và xuất PNG vẫn hoạt động bình thường.
              </p>
            </div>
          </div>
        </div>
      )}

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        {/* 1. Thông tin sản phẩm + 2. Chọn dạng seeding */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-7">
            <label
              htmlFor="product-info-input"
              className="mb-1.5 block text-xs font-bold text-slate-800"
            >
              1. Thông tin sản phẩm hoặc link sản phẩm{" "}
              <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="product-info-input"
              rows={4}
              value={product.freeformDescription}
              onChange={(e) =>
                onUpdateProduct({ freeformDescription: e.target.value })
              }
              placeholder="Dán thông tin sản phẩm (tên, tính năng, giá/ưu đãi, bảo hành, cách xưng hô...) hoặc dán link sản phẩm..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
            />
          </div>

          <div className="md:col-span-5">
            <label
              htmlFor="seeding-type-select"
              className="mb-1.5 block text-xs font-bold text-slate-800"
            >
              2. Chọn dạng seeding <span className="text-rose-500">*</span>
            </label>
            <select
              id="seeding-type-select"
              aria-label="Chọn dạng seeding"
              value={draft.seedingType}
              onChange={(e) => onUpdateSeedingType(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            >
              {SEEDING_TYPES.map((typeOption) => (
                <option key={typeOption} value={typeOption}>
                  {typeOption}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
              AI sẽ viết kịch bản hội thoại bám sát dạng seeding đã chọn và thông tin sản phẩm bên cạnh.
            </p>
          </div>
        </div>

        {/* Dàn ý mong muốn */}
        <div>
          <label
            htmlFor="desired-outline-input"
            className="mb-1.5 block text-xs font-bold text-slate-800"
          >
            Dàn ý mong muốn
          </label>
          <textarea
            id="desired-outline-input"
            rows={2}
            value={draft.desiredOutline ?? ""}
            onChange={(e) => onUpdateDesiredOutline(e.target.value)}
            placeholder="Nhập dàn ý, tình huống cụ thể, chi tiết bổ sung hoặc điểm nhấn bạn muốn AI bám theo trong hội thoại seeding..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        {/* Ảnh seeding mẫu từ mạng */}
        <div
          data-testid="reference-image-box"
          onPaste={(e) => {
            const items = e.clipboardData?.items;
            if (!items) return;
            for (const item of items) {
              if (item.type.startsWith("image/")) {
                const file = item.getAsFile();
                if (file) {
                  e.preventDefault();
                  void handleReferenceFile(file);
                  break;
                }
              }
            }
          }}
          className="rounded-xl border border-dashed border-slate-300 bg-slate-50/80 p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="block text-xs font-bold text-slate-800">
                Ảnh seeding mẫu từ mạng (tùy chọn)
              </span>
              <p className="text-[11px] text-slate-500">
                Tải ảnh hoặc bấm vào khung rồi dán (<code className="rounded bg-slate-200 px-1">Ctrl+V</code>): AI tự tách bộ hội thoại từ ảnh vào bảng biên tập (nếu có nhập thêm sản phẩm ở ô 1, AI sẽ học văn phong ảnh mẫu viết sang sản phẩm của bạn).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50">
                <ImagePlus className="h-3.5 w-3.5" />
                {hasReferenceImage ? "Đổi ảnh mẫu" : "Tải ảnh mẫu"}
                <input
                  id="reference-image-input"
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleReferenceFile(f);
                    e.target.value = "";
                  }}
                />
              </label>
              {hasReferenceImage && (
                <button
                  type="button"
                  onClick={() => onUpdateReferenceImage(undefined)}
                  className="inline-flex items-center gap-1 rounded-xl bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Bỏ ảnh
                </button>
              )}
            </div>
          </div>

          {draft.referenceImageDataUrl && (
            <div className="mt-2.5 flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2">
              <img
                src={draft.referenceImageDataUrl}
                alt="Ảnh seeding mẫu"
                className="h-20 w-20 shrink-0 rounded-lg border border-slate-200 object-cover"
              />
              <div className="text-xs text-slate-600">
                <p className="font-semibold text-slate-800">
                  Đã nhận ảnh seeding mẫu
                </p>
                <p className="mt-0.5 text-[11px]">
                  Bấm <strong>AI LÀM NỐT</strong> để AI đọc ảnh và tự động đổ bộ hội thoại vào bảng biên tập.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* 3. Tùy chọn tăng sự chân thật */}
        <div className="border-t border-slate-100 pt-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800">
              3. Tùy chọn tăng sự chân thật ({draft.realismOptions.length} đang chọn)
            </span>
          </div>

          <div
            data-testid="realism-options-grid"
            className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3"
          >
            {REALISM_OPTIONS.map((opt) => {
              const checked = draft.realismOptions.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => onToggleRealismOption(opt)}
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs transition ${
                    checked
                      ? "border-indigo-500 bg-indigo-50/70 font-semibold text-indigo-950"
                      : "border-slate-200 bg-slate-50/70 text-slate-700 hover:border-slate-300 hover:bg-white"
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      checked
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-slate-300 bg-white"
                    }`}
                  >
                    {checked && <Check className="h-3 w-3" />}
                  </span>
                  <span className="leading-snug">{opt}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 4. Thiết lập hội thoại */}
        <div className="border-t border-slate-100 pt-3">
          <h3 className="mb-2.5 text-xs font-bold text-slate-800">
            4. Thiết lập hội thoại
          </h3>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor="draft-name-input"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Tên hội thoại
              </label>
              <input
                id="draft-name-input"
                type="text"
                value={draft.name}
                onChange={(e) => onUpdateDraftName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label
                htmlFor="customer-name-input"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Tên khách hàng
              </label>
              <input
                id="customer-name-input"
                type="text"
                value={conversation.customerName}
                onChange={(e) => {
                  const val = e.target.value;
                  onUpdateConversation({
                    customerName: val,
                    ...(conversation.chatTitleOverridden
                      ? {}
                      : { chatTitle: val || "Khách hàng" }),
                  });
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label
                htmlFor="customer-gender-select"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Giới tính (xưng hô)
              </label>
              <select
                id="customer-gender-select"
                aria-label="Giới tính khách hàng"
                value={conversation.customerGender ?? "auto"}
                onChange={(e) =>
                  onUpdateConversation({
                    customerGender: e.target.value as CustomerGender,
                  })
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-sky-500"
              >
                {CUSTOMER_GENDER_OPTIONS.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="shop-call-name-input"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Tên gọi Shop
              </label>
              <input
                id="shop-call-name-input"
                type="text"
                value={conversation.shopCallName ?? ""}
                onChange={(e) =>
                  onUpdateConversation({ shopCallName: e.target.value })
                }
                placeholder="Ví dụ: em ơi, shop ơi, bạn Lan..."
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label
                  htmlFor="chat-title-input"
                  className="text-xs font-semibold text-slate-700"
                >
                  Tiêu đề khung chat
                </label>
                {conversation.chatTitleOverridden && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateConversation({
                        chatTitleOverridden: false,
                        chatTitle: conversation.customerName || "Khách hàng",
                      })
                    }
                    className="text-[11px] font-semibold text-sky-600 hover:underline"
                  >
                    Theo tên khách
                  </button>
                )}
              </div>
              <input
                id="chat-title-input"
                type="text"
                value={
                  conversation.chatTitleOverridden
                    ? conversation.chatTitle
                    : conversation.customerName
                }
                onChange={(e) =>
                  onUpdateConversation({
                    chatTitle: e.target.value,
                    chatTitleOverridden: true,
                  })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label
                htmlFor="start-time-input"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Giờ bắt đầu
              </label>
              <input
                id="start-time-input"
                type="text"
                value={conversation.startTime}
                onChange={(e) =>
                  onUpdateConversation({ startTime: e.target.value })
                }
                placeholder="16:10"
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-sky-500"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <span className="mb-1 block text-xs font-semibold text-slate-700">
                Avatar khách hàng
              </span>
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
                {customerAvatar?.dataUrl ? (
                  <img
                    src={customerAvatar.dataUrl}
                    alt="Avatar khách hàng"
                    className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-slate-300"
                  />
                ) : (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-600 text-xs font-bold text-white">
                    {getInitials(conversation.customerName || "KH")}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <label className="cursor-pointer rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-sky-700 ring-1 ring-slate-200 hover:bg-sky-50">
                    {customerAvatar ? "Thay ảnh" : "Tải lên"}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void onUploadAvatar("customer", f);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  {customerAvatar && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateConversation({ customerAvatarId: undefined })
                      }
                      className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-rose-600 ring-1 ring-slate-200 hover:bg-rose-50"
                    >
                      Bỏ
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Số hội thoại mong muốn + AI LÀM NỐT */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
          <div className="flex items-center gap-2.5">
            <label
              htmlFor="message-count-input"
              className="text-xs font-bold text-slate-800"
            >
              Số hội thoại mong muốn:
            </label>
            <input
              id="message-count-input"
              type="number"
              inputMode="numeric"
              min={2}
              max={30}
              value={messageCountInput}
              onFocus={() => {
                isMessageCountFocusedRef.current = true;
              }}
              onChange={(e) => {
                const raw = e.target.value;
                setMessageCountInput(raw);
                if (raw.trim() === "") return;
                const parsed = Number(raw);
                if (Number.isFinite(parsed)) {
                  onUpdateMessageCount(
                    Math.min(30, Math.max(2, Math.round(parsed)))
                  );
                }
              }}
              onBlur={() => {
                isMessageCountFocusedRef.current = false;
                const parsed = Number(messageCountInput);
                const clamped =
                  messageCountInput.trim() === "" || !Number.isFinite(parsed)
                    ? Math.min(30, Math.max(2, draft.messageCount || 8))
                    : Math.min(30, Math.max(2, Math.round(parsed)));
                setMessageCountInput(String(clamped));
                onUpdateMessageCount(clamped);
              }}
              className="w-20 rounded-xl border border-slate-300 px-2.5 py-1.5 text-sm font-semibold text-slate-900 outline-none focus:border-sky-500"
            />
          </div>

          <button
            type="button"
            disabled={!canGenerateDialogue || isGeneratingDialogue}
            onClick={onGenerateDialogue}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 px-5 py-2.5 text-xs font-extrabold tracking-wide text-white shadow-sm transition hover:from-indigo-700 hover:to-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isGeneratingDialogue ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                AI ĐANG VIẾT HỘI THOẠI...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                AI LÀM NỐT
              </>
            )}
          </button>
        </div>

        {dialogueError && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{dialogueError}</span>
            </div>
            <button
              type="button"
              disabled={isGeneratingDialogue || !canGenerateDialogue}
              onClick={onGenerateDialogue}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              <RefreshCw className="h-3 w-3" /> Thử lại
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
