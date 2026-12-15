"use client";

import React, { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Clock,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  ImagePlus,
  Loader2,
  Plus,
  Scissors,
  Smile,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  ChatMessage,
  DraftDocument,
  MediaAsset,
  MessageImageSlot,
  MessageKind,
  ReactionItem,
  SenderRole,
} from "@/types/seeding";
import {
  createEmptyImageSlot,
  createEmptyReaction,
} from "@/lib/defaults";

const QUICK_EMOJIS = ["❤️", "👍", "😆", "😮", "😢", "🙏", "🔥", "✨", "👏", "💯"];
const QUICK_TEXT_EMOJIS = ["😊", "😄", "❤️", "👍", "🙏", "📦", "✨", "🔥", "👌", "🥰"];

interface EditorTablePanelProps {
  draft: DraftDocument;
  assets: MediaAsset[];
  assetsMap: Map<string, MediaAsset>;
  rewritingMessageId: string | null;
  onAddMessage: (
    sender: SenderRole,
    insertIndex?: number,
    kind?: MessageKind
  ) => void;
  onUpdateMessage: (messageId: string, patch: Partial<ChatMessage>) => void;
  onDuplicateMessage: (messageId: string) => void;
  onDeleteMessage: (messageId: string) => void;
  onMoveMessage: (
    fromIndex: number,
    toIndex: number,
    newSender?: SenderRole
  ) => void;
  onRecalculateTimes: () => void;
  onUploadSlotImage: (
    messageId: string,
    slotId: string,
    file: File
  ) => Promise<void>;
  onRewriteMessage: (messageId: string) => void;
}

export function EditorTablePanel({
  draft,
  assets,
  assetsMap,
  rewritingMessageId,
  onAddMessage,
  onUpdateMessage,
  onDuplicateMessage,
  onDeleteMessage,
  onMoveMessage,
  onRecalculateTimes,
  onUploadSlotImage,
  onRewriteMessage,
}: EditorTablePanelProps) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<SenderRole | null>(null);
  const dragIndexRef = useRef<number | null>(null);
  const pointerDownTagRef = useRef<string | null>(null);
  const [emojiMenuMessageId, setEmojiMenuMessageId] = useState<string | null>(
    null
  );

  const { messages } = draft;

  const handleKindChange = (msg: ChatMessage, newKind: MessageKind) => {
    if (newKind === msg.kind) return;
    if (newKind === "text") {
      onUpdateMessage(msg.id, { kind: "text" });
      return;
    }
    if (newKind === "image") {
      const nextSlots =
        msg.images.length > 0
          ? [msg.images[0]]
          : [createEmptyImageSlot("Chọn ảnh minh họa")];
      onUpdateMessage(msg.id, { kind: "image", images: nextSlots });
      return;
    }
    // Album: ensure at least 3 slots if coming from empty/1-slot
    const existing = [...msg.images];
    while (existing.length < 3) {
      existing.push(
        createEmptyImageSlot(`Chọn ảnh #${existing.length + 1} trong album`)
      );
    }
    onUpdateMessage(msg.id, { kind: "album", images: existing });
  };

  const updateSlot = (
    msg: ChatMessage,
    slotId: string,
    patch: Partial<MessageImageSlot>
  ) => {
    const nextSlots = msg.images.map((slot) =>
      slot.id === slotId ? { ...slot, ...patch } : slot
    );
    onUpdateMessage(msg.id, { images: nextSlots });
  };

  const moveSlot = (msg: ChatMessage, index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= msg.images.length) return;
    const next = [...msg.images];
    const [removed] = next.splice(index, 1);
    next.splice(target, 0, removed);
    onUpdateMessage(msg.id, { images: next });
  };

  const removeSlot = (msg: ChatMessage, slotId: string) => {
    const next = msg.images.filter((s) => s.id !== slotId);
    onUpdateMessage(msg.id, { images: next });
  };

  const addSlot = (msg: ChatMessage) => {
    onUpdateMessage(msg.id, {
      images: [
        ...msg.images,
        createEmptyImageSlot(`Chọn ảnh #${msg.images.length + 1}`),
      ],
    });
  };

  const updateReaction = (
    msg: ChatMessage,
    reactionId: string,
    patch: Partial<ReactionItem>
  ) => {
    const next = msg.reactions.map((r) =>
      r.id === reactionId ? { ...r, ...patch } : r
    );
    onUpdateMessage(msg.id, { reactions: next });
  };

  const removeReaction = (msg: ChatMessage, reactionId: string) => {
    onUpdateMessage(msg.id, {
      reactions: msg.reactions.filter((r) => r.id !== reactionId),
    });
  };

  const addReaction = (msg: ChatMessage, emoji = "❤️") => {
    onUpdateMessage(msg.id, {
      reactions: [...msg.reactions, createEmptyReaction(emoji, 1)],
    });
  };

  return (
    <div className="space-y-4">
      {/* Bảng biên tập từng dòng tin */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Bảng biên tập hội thoại ({messages.length} dòng)
            </h3>
            <p className="text-xs text-slate-500">
              Mọi thay đổi được cập nhật ngay lập tức sang khung xem trước. Kéo thả để đổi thứ tự.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {messages.length > 1 && (
              <button
                type="button"
                onClick={onRecalculateTimes}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Clock className="h-3.5 w-3.5" />
                Sắp lại giờ theo thứ tự
              </button>
            )}
            <button
              type="button"
              onClick={() => onAddMessage("customer")}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-900"
            >
              <Plus className="h-3.5 w-3.5" /> Tin Khách
            </button>
            <button
              type="button"
              onClick={() => onAddMessage("shop")}
              className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
            >
              <Plus className="h-3.5 w-3.5" /> Tin Shop
            </button>
          </div>
        </div>

        {messages.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <p className="text-sm font-medium text-slate-700">
              Bảng hội thoại đang trống
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Bạn có thể bấm &ldquo;Tạo hội thoại&rdquo; bằng AI ở phía trên hoặc thêm dòng tin thủ công bên dưới.
            </p>
            <div className="mt-3 flex justify-center gap-2">
              <button
                type="button"
                onClick={() => onAddMessage("customer")}
                className="rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900"
              >
                + Thêm tin Khách đầu tiên
              </button>
              <button
                type="button"
                onClick={() => onAddMessage("shop")}
                className="rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
              >
                + Thêm tin Shop
              </button>
            </div>
          </div>
        ) : (
          (() => {
            const customerItems = messages
              .map((msg, index) => ({ msg, index }))
              .filter((item) => item.msg.sender === "customer");
            const shopItems = messages
              .map((msg, index) => ({ msg, index }))
              .filter((item) => item.msg.sender === "shop");

            const resolveDragFromIndex = (e: React.DragEvent): number | null => {
              if (dragIndexRef.current !== null) return dragIndexRef.current;
              if (dragIndex !== null) return dragIndex;
              const raw = e.dataTransfer.getData("application/x-seeding-row");
              const parsed = Number(raw);
              return raw !== "" && Number.isInteger(parsed) ? parsed : null;
            };

            const clearDragState = () => {
              dragIndexRef.current = null;
              setDragIndex(null);
              setDragOverIndex(null);
              setDragOverColumn(null);
            };

            const renderMessageCard = (msg: ChatMessage, index: number) => {
              const isCustomer = msg.sender === "customer";
              const isDragging = dragIndex === index;
              const isDragTarget =
                dragOverIndex === index &&
                dragIndex !== null &&
                dragIndex !== index;

              return (
                <div
                  key={msg.id}
                  data-testid={`message-row-${index}`}
                  draggable
                  onMouseDown={(e) => {
                    pointerDownTagRef.current =
                      (e.target as HTMLElement)?.tagName ?? null;
                  }}
                  onDragStart={(e) => {
                    const tag = pointerDownTagRef.current;
                    if (
                      tag === "TEXTAREA" ||
                      tag === "INPUT" ||
                      tag === "SELECT" ||
                      tag === "OPTION"
                    ) {
                      e.preventDefault();
                      return;
                    }
                    dragIndexRef.current = index;
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData(
                      "application/x-seeding-row",
                      String(index)
                    );
                    requestAnimationFrame(() => {
                      if (dragIndexRef.current === index) {
                        setDragIndex(index);
                      }
                    });
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setDragOverIndex(index);
                    setDragOverColumn(msg.sender);
                  }}
                  onDragLeave={() => {
                    if (dragOverIndex === index) setDragOverIndex(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const fromIdx = resolveDragFromIndex(e);
                    if (fromIdx !== null) {
                      onMoveMessage(fromIdx, index, msg.sender);
                    }
                    clearDragState();
                  }}
                  onDragEnd={clearDragState}
                  className={`flex flex-col justify-between rounded-2xl border p-3 transition ${
                    isDragging ? "opacity-50" : "opacity-100"
                  } ${
                    isDragTarget
                      ? "border-indigo-500 bg-indigo-50/50 ring-2 ring-indigo-300"
                      : isCustomer
                        ? "border-slate-200 bg-white"
                        : "border-sky-200 bg-sky-50/40"
                  }`}
                >
                  <div>
                  {/* Row Header */}
                  <div className="mb-2 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        role="button"
                        tabIndex={0}
                        data-testid={`drag-handle-${index}`}
                        title="Kéo thả để đổi vị trí hoặc kéo sang cột bên để đổi Khách/Shop"
                        className="inline-flex cursor-grab items-center rounded-lg border border-slate-200 bg-slate-50 p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 active:cursor-grabbing"
                      >
                        <GripVertical className="h-4 w-4" />
                      </span>
                      <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                        #{index + 1}
                      </span>

                      {/* Sender Toggle */}
                      <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateMessage(msg.id, { sender: "customer" })
                          }
                          className={`rounded-md px-2 py-0.5 text-xs font-semibold transition ${
                            isCustomer
                              ? "bg-slate-800 text-white"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          Khách
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateMessage(msg.id, { sender: "shop" })
                          }
                          className={`rounded-md px-2 py-0.5 text-xs font-semibold transition ${
                            !isCustomer
                              ? "bg-sky-600 text-white"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          Shop
                        </button>
                      </div>

                      {/* Kind Selector */}
                      <select
                        aria-label={`Loại tin dòng ${index + 1}`}
                        value={msg.kind}
                        onChange={(e) =>
                          handleKindChange(msg, e.target.value as MessageKind)
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 outline-none focus:border-sky-500"
                      >
                        <option value="text">Chữ</option>
                        <option value="image">Ảnh</option>
                        <option value="album">Album</option>
                      </select>

                      {/* Timestamp & Toggle */}
                      <input
                        type="text"
                        aria-label={`Giờ dòng ${index + 1}`}
                        value={msg.timestampText}
                        onChange={(e) =>
                          onUpdateMessage(msg.id, {
                            timestampText: e.target.value,
                          })
                        }
                        className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 outline-none focus:border-sky-500"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateMessage(msg.id, { showTime: !msg.showTime })
                        }
                        title={msg.showTime ? "Đang hiện giờ" : "Đang ẩn giờ"}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium ${
                          msg.showTime
                            ? "bg-slate-100 text-slate-700"
                            : "bg-slate-50 text-slate-400"
                        }`}
                      >
                        {msg.showTime ? (
                          <Eye className="h-3 w-3" />
                        ) : (
                          <EyeOff className="h-3 w-3" />
                        )}
                        Giờ
                      </button>
                    </div>

                    {/* Row ordering & action buttons */}
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => onMoveMessage(index, index - 1)}
                        title="Di chuyển lên"
                        aria-label={`Di chuyển dòng ${index + 1} lên`}
                        className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={index === messages.length - 1}
                        onClick={() => onMoveMessage(index, index + 1)}
                        title="Di chuyển xuống"
                        aria-label={`Di chuyển dòng ${index + 1} xuống`}
                        className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onAddMessage(msg.sender, index)}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        + Trước
                      </button>
                      <button
                        type="button"
                        onClick={() => onAddMessage(msg.sender, index + 1)}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        + Sau
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicateMessage(msg.id)}
                        title="Nhân đôi dòng"
                        className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={rewritingMessageId === msg.id}
                        onClick={() => onRewriteMessage(msg.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                      >
                        {rewritingMessageId === msg.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Sparkles className="h-3 w-3" />
                        )}
                        Viết lại tin này
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMessage(msg.id)}
                        title="Xóa dòng"
                        aria-label={`Xóa dòng ${index + 1}`}
                        className="rounded-lg border border-slate-200 bg-white p-1 text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Text / Caption input */}
                  <div className="relative">
                    <textarea
                      aria-label={`Nội dung dòng ${index + 1}`}
                      onDragOver={(e) => {
                        if (dragIndexRef.current !== null) {
                          e.preventDefault();
                        }
                      }}
                      rows={Math.min(
                        6,
                        Math.max(2, msg.text.split("\n").length)
                      )}
                      value={msg.text}
                      onChange={(e) =>
                        onUpdateMessage(msg.id, { text: e.target.value })
                      }
                      placeholder={
                        msg.kind === "text"
                          ? "Nhập nội dung tin nhắn (Enter để xuống dòng)..."
                          : "Chú thích kèm ảnh/album (tùy chọn)..."
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 pr-9 text-sm text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEmojiMenuMessageId(
                          emojiMenuMessageId === msg.id ? null : msg.id
                        )
                      }
                      title="Chèn emoji"
                      className="absolute right-2 bottom-2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <Smile className="h-4 w-4" />
                    </button>

                    {emojiMenuMessageId === msg.id && (
                      <div className="mt-1 flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
                        {QUICK_TEXT_EMOJIS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => {
                              onUpdateMessage(msg.id, {
                                text: `${msg.text}${em}`,
                              });
                              setEmojiMenuMessageId(null);
                            }}
                            className="rounded-lg px-1.5 py-0.5 text-base hover:bg-slate-100"
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Image / Album Slots Editor */}
                  {msg.kind !== "text" && (
                    <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700">
                          {msg.kind === "album"
                            ? `Ảnh trong album (${msg.images.length})`
                            : "Ảnh đính kèm"}
                        </span>
                        {(msg.kind === "album" || msg.images.length === 0) && (
                          <button
                            type="button"
                            onClick={() => addSlot(msg)}
                            className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-sky-700 ring-1 ring-slate-200 hover:bg-sky-50"
                          >
                            <ImagePlus className="h-3 w-3" /> Thêm ô ảnh
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {msg.images.map((slot, slotIdx) => {
                          const asset = slot.assetId
                            ? assetsMap.get(slot.assetId)
                            : undefined;
                          return (
                            <div
                              key={slot.id}
                              data-testid={`slot-${index}-${slotIdx}`}
                              className="flex flex-col gap-1.5 rounded-xl border border-slate-200 bg-white p-2"
                            >
                              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                                <span>Ảnh #{slotIdx + 1}</span>
                                <div className="flex items-center gap-1">
                                  {msg.images.length > 1 && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={slotIdx === 0}
                                        onClick={() =>
                                          moveSlot(msg, slotIdx, -1)
                                        }
                                        title="Đưa ảnh sang trái"
                                        className="rounded px-1 hover:bg-slate-100 disabled:opacity-30"
                                      >
                                        ←
                                      </button>
                                      <button
                                        type="button"
                                        disabled={
                                          slotIdx === msg.images.length - 1
                                        }
                                        onClick={() =>
                                          moveSlot(msg, slotIdx, 1)
                                        }
                                        title="Đưa ảnh sang phải"
                                        className="rounded px-1 hover:bg-slate-100 disabled:opacity-30"
                                      >
                                        →
                                      </button>
                                    </>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => removeSlot(msg, slot.id)}
                                    title="Bỏ ảnh này"
                                    className="text-rose-500 hover:text-rose-700"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>

                              <div className="aspect-4/3 overflow-hidden rounded-lg bg-slate-100">
                                {asset?.dataUrl ? (
                                  <img
                                    src={asset.dataUrl}
                                    alt={slot.caption || asset.name}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-full w-full flex-col items-center justify-center border-2 border-dashed border-amber-300 bg-amber-50/70 p-2 text-center text-[11px] text-amber-800">
                                    <span className="font-semibold">
                                      Ô chờ ảnh
                                    </span>
                                    <span className="line-clamp-2">
                                      {slot.placeholderText}
                                    </span>
                                  </div>
                                )}
                              </div>

                              {/* Replace/Upload directly */}
                              <label className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100">
                                <Upload className="h-3 w-3" />
                                {asset ? "Thay tệp ảnh" : "Chọn tệp ảnh"}
                                <input
                                  type="file"
                                  accept="image/*"
                                  aria-label={`Tải ảnh cho dòng ${index + 1} ô ${slotIdx + 1}`}
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                      void onUploadSlotImage(
                                        msg.id,
                                        slot.id,
                                        file
                                      );
                                    }
                                    e.target.value = "";
                                  }}
                                />
                              </label>

                              {/* Pick from library */}
                              {assets.length > 0 && (
                                <select
                                  aria-label={`Chọn ảnh thư viện dòng ${index + 1} ô ${slotIdx + 1}`}
                                  value={slot.assetId ?? ""}
                                  onChange={(e) =>
                                    updateSlot(msg, slot.id, {
                                      assetId: e.target.value || undefined,
                                    })
                                  }
                                  className="w-full rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-[11px] text-slate-700"
                                >
                                  <option value="">-- Chọn từ thư viện --</option>
                                  {assets.map((a) => (
                                    <option key={a.id} value={a.id}>
                                      {a.label || a.name}
                                    </option>
                                  ))}
                                </select>
                              )}

                              {!asset && (
                                <input
                                  type="text"
                                  aria-label={`Mô tả ô chờ dòng ${index + 1} ô ${slotIdx + 1}`}
                                  value={slot.placeholderText}
                                  onChange={(e) =>
                                    updateSlot(msg, slot.id, {
                                      placeholderText: e.target.value,
                                    })
                                  }
                                  placeholder="Mô tả ảnh chờ..."
                                  className="w-full rounded-lg border border-slate-200 px-2 py-1 text-[11px] text-slate-700 outline-none focus:border-sky-500"
                                />
                              )}

                              <input
                                type="text"
                                value={slot.caption}
                                onChange={(e) =>
                                  updateSlot(msg, slot.id, {
                                    caption: e.target.value,
                                  })
                                }
                                placeholder="Chú thích ảnh (tùy chọn)"
                                className="w-full rounded-lg border border-slate-200 px-2 py-1 text-[11px] text-slate-700 outline-none focus:border-sky-500"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  </div>

                  {/* Reactions & Page break bar */}
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {msg.reactions.map((react) => (
                        <div
                          key={react.id}
                          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-xs"
                        >
                          <select
                            aria-label={`Emoji cảm xúc dòng ${index + 1}`}
                            value={
                              QUICK_EMOJIS.includes(react.emoji)
                                ? react.emoji
                                : "__custom__"
                            }
                            onChange={(e) => {
                              if (e.target.value !== "__custom__") {
                                updateReaction(msg, react.id, {
                                  emoji: e.target.value,
                                });
                              }
                            }}
                            className="bg-transparent text-xs outline-none"
                          >
                            {QUICK_EMOJIS.map((em) => (
                              <option key={em} value={em}>
                                {em}
                              </option>
                            ))}
                            {!QUICK_EMOJIS.includes(react.emoji) && (
                              <option value="__custom__">
                                {react.emoji}
                              </option>
                            )}
                          </select>
                          <input
                            type="number"
                            aria-label={`Số lượt cảm xúc dòng ${index + 1}`}
                            min={0}
                            max={999}
                            value={react.count}
                            onChange={(e) =>
                              updateReaction(msg, react.id, {
                                count: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-10 rounded border border-slate-200 px-1 py-0.5 text-center text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateReaction(msg, react.id, {
                                visible: !react.visible,
                              })
                            }
                            title={react.visible ? "Đang hiện" : "Đang ẩn"}
                            className="text-slate-500 hover:text-slate-800"
                          >
                            {react.visible ? (
                              <Eye className="h-3 w-3" />
                            ) : (
                              <EyeOff className="h-3 w-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeReaction(msg, react.id)}
                            title="Xóa cảm xúc"
                            className="text-rose-500 hover:text-rose-700"
                          >
                            ×
                          </button>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => addReaction(msg, "❤️")}
                        className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:border-sky-400 hover:text-sky-700"
                      >
                        <Plus className="h-3 w-3" /> Cảm xúc
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onAddMessage("customer", index + 1)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-100"
                      >
                        <Plus className="h-3 w-3" /> Tin khách
                      </button>
                      <button
                        type="button"
                        onClick={() => onAddMessage("shop", index + 1)}
                        className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-700 hover:border-sky-300 hover:bg-sky-100"
                      >
                        <Plus className="h-3 w-3" /> Tin shop
                      </button>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100">
                        <input
                          type="checkbox"
                          checked={msg.pageBreakAfter}
                          onChange={(e) =>
                            onUpdateMessage(msg.id, {
                              pageBreakAfter: e.target.checked,
                            })
                          }
                          className="h-3.5 w-3.5 rounded accent-indigo-600"
                        />
                        <Scissors className="h-3 w-3 text-indigo-600" />
                        Ngắt khung sau tin này
                      </label>
                    </div>
                  </div>
                </div>
              );
            };

            const renderColumn = (
              colRole: SenderRole,
              label: string,
              items: Array<{ msg: ChatMessage; index: number }>
            ) => {
              const isOverCol = dragOverColumn === colRole && dragIndex !== null;
              const isCustomerCol = colRole === "customer";
              return (
                <div
                  data-testid={`editor-column-${colRole}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverColumn(colRole);
                  }}
                  onDragLeave={(e) => {
                    if (
                      e.currentTarget === e.target &&
                      dragOverColumn === colRole
                    ) {
                      setDragOverColumn(null);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const fromIdx = resolveDragFromIndex(e);
                    if (fromIdx !== null) {
                      onMoveMessage(fromIdx, fromIdx, colRole);
                    }
                    clearDragState();
                  }}
                  className={`flex min-h-40 flex-col gap-3 rounded-2xl border p-2.5 transition ${
                    isOverCol
                      ? "border-indigo-400 bg-indigo-50/40 ring-2 ring-indigo-200"
                      : isCustomerCol
                        ? "border-slate-200 bg-slate-50/60"
                        : "border-sky-200 bg-sky-50/30"
                  }`}
                >
                  <div
                    className={`flex items-center justify-between rounded-xl px-3 py-1.5 text-xs font-bold ${
                      isCustomerCol
                        ? "bg-slate-200/70 text-slate-800"
                        : "bg-sky-100/80 text-sky-900"
                    }`}
                  >
                    <span>
                      {label} ({items.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => onAddMessage(colRole)}
                      className="rounded-lg bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-white"
                    >
                      + Thêm
                    </button>
                  </div>

                  {items.length === 0 ? (
                    <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white/70 p-6 text-center text-xs text-slate-500">
                      Kéo tin từ cột bên thả vào đây để đổi sang{" "}
                      {isCustomerCol ? "Khách" : "Shop"}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {items.map(({ msg, index }) =>
                        renderMessageCard(msg, index)
                      )}
                    </div>
                  )}

                  {dragIndex !== null && (
                    <div className="rounded-xl border border-dashed border-indigo-300 bg-indigo-50/70 py-2 text-center text-[11px] font-semibold text-indigo-700">
                      Thả vào cột {isCustomerCol ? "Khách (trái)" : "Shop (phải)"}
                    </div>
                  )}
                </div>
              );
            };

            return (
              <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2">
                {renderColumn("customer", "← Bên trái: Khách", customerItems)}
                {renderColumn("shop", "Bên phải: Shop →", shopItems)}
              </div>
            );
          })()
        )}
      </section>
    </div>
  );
}
