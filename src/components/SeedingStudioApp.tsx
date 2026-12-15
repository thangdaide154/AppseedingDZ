"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FilePlus2,
  Loader2,
  MessageSquareText,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type {
  ChatMessage,
  ConversationSettings,
  CustomFont,
  DraftDocument,
  MediaAsset,
  MessageKind,
  PresentationSettings,
  ProductInfo,
  SenderRole,
} from "@/types/seeding";
import {
  createEmptyDraft,
  createEmptyImageSlot,
  createEmptyMessage,
  createId,
  DEFAULT_FONT_FAMILY,
  DEFAULT_FONT_SIZE,
  REALISM_OPTIONS,
  recalculateTimestamps,
  SEEDING_TYPES,
} from "@/lib/defaults";
import {
  deleteCustomFontFromDb,
  deleteDraftFromDb,
  getActiveDraftId,
  loadAllAssets,
  loadAllCustomFonts,
  loadAllDrafts,
  readFileAsMediaAsset,
  readFontFileAsCustomFont,
  saveAsset,
  saveCustomFont,
  saveDraft,
  setActiveDraftId,
  splitTwoColumnChatImageIfDetected,
} from "@/lib/storage";
import { ProductAndIdeasPanel } from "@/components/ProductAndIdeasPanel";
import { EditorTablePanel } from "@/components/EditorTablePanel";
import { PresentationAndExportPanel } from "@/components/PresentationAndExportPanel";
import { LivePreviewPanel } from "@/components/LivePreviewPanel";
import { ExportPageCanvas } from "@/components/ChatFrameView";
import { paginateMessages } from "@/lib/pagination";
import type { ExportPageLayout } from "@/types/seeding";

interface RewriteModalState {
  messageId: string;
  originalText: string;
  suggestedText: string | null;
  instruction: string;
  loading: boolean;
  error: string | null;
}

export function SeedingStudioApp() {
  const [hydrated, setHydrated] = useState(false);
  const [drafts, setDrafts] = useState<DraftDocument[]>([]);
  const [activeDraft, setActiveDraft] = useState<DraftDocument>(() =>
    createEmptyDraft("Bản nháp 1")
  );
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [customFonts, setCustomFonts] = useState<CustomFont[]>([]);
  const [fontRevision, setFontRevision] = useState(0);

  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">(
    "saved"
  );
  const [lastSavedTime, setLastSavedTime] = useState<string>("");

  const [aiConfigured, setAiConfigured] = useState(true);
  const [aiModel, setAiModel] = useState("gpt-4o-mini");

  const [showProductPanel, setShowProductPanel] = useState(true);
  const [mobileTab, setMobileTab] = useState<"edit" | "preview">("edit");

  const [isGeneratingDialogue, setIsGeneratingDialogue] = useState(false);
  const [dialogueError, setDialogueError] = useState<string | null>(null);
  const [confirmRegenerateOpen, setConfirmRegenerateOpen] = useState(false);

  const [rewriteModal, setRewriteModal] = useState<RewriteModalState | null>(
    null
  );

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editorSectionRef = useRef<HTMLDivElement | null>(null);
  const exportRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const [clientMounted, setClientMounted] = useState(false);

  useEffect(() => {
    setClientMounted(true);
  }, []);

  const assetsMap = useMemo(() => {
    const map = new Map<string, MediaAsset>();
    assets.forEach((a) => map.set(a.id, a));
    return map;
  }, [assets]);

  const pages: ExportPageLayout[] = useMemo(() => {
    if (!clientMounted) {
      return [{ pageIndex: 0, frames: [{ frameIndex: 0, chunks: [] }] }];
    }
    return paginateMessages(
      activeDraft.messages,
      activeDraft.presentation,
      assetsMap
    );
  }, [
    clientMounted,
    activeDraft.messages,
    activeDraft.presentation,
    assetsMap,
    fontRevision,
  ]);

  // Register custom fonts in <style> + FontFace API so Preview, Pagination & PNG Export render identically
  useEffect(() => {
    if (typeof document === "undefined") return;
    const styleId = "dz-custom-fonts-style";
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }

    styleEl.textContent = customFonts
      .map((f) => {
        const safeName = f.name.replace(/["'\\]/g, "");
        return `@font-face { font-family: "${safeName}"; src: url("${f.dataUrl}"); font-display: swap; }`;
      })
      .join("\n");

    let cancelled = false;
    if (typeof FontFace !== "undefined" && document.fonts) {
      Promise.all(
        customFonts.map(async (f) => {
          try {
            const safeName = f.name.replace(/["'\\]/g, "");
            const face = new FontFace(safeName, `url("${f.dataUrl}")`);
            const loaded = await face.load();
            document.fonts.add(loaded);
          } catch {
            // Ignore malformed font binary
          }
        })
      ).then(() => {
        if (!cancelled) {
          setFontRevision((v) => v + 1);
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [customFonts]);

  // Initial load from IndexedDB + AI status
  useEffect(() => {
    let active = true;

    async function init() {
      try {
        const [loadedDrafts, loadedAssets, loadedFonts, savedActiveId] =
          await Promise.all([
            loadAllDrafts(),
            loadAllAssets(),
            loadAllCustomFonts().catch(() => [] as CustomFont[]),
            getActiveDraftId(),
          ]);

        if (!active) return;

        setAssets(loadedAssets);
        setCustomFonts(loadedFonts);

        if (loadedDrafts.length > 0) {
          const validTypes = new Set<string>(SEEDING_TYPES);
          const validRealism = new Set<string>(REALISM_OPTIONS);
          const normalized = loadedDrafts.map((d) => ({
            ...d,
            seedingType: validTypes.has(d.seedingType)
              ? d.seedingType
              : SEEDING_TYPES[0],
            desiredOutline: d.desiredOutline ?? "",
            realismOptions: Array.isArray(d.realismOptions)
              ? d.realismOptions.filter((opt) => validRealism.has(opt))
              : [],
            conversation: {
              ...d.conversation,
              customerGender: d.conversation?.customerGender || "auto",
              shopCallName: d.conversation?.shopCallName ?? "",
            },
            messages: Array.isArray(d.messages)
              ? d.messages.map((m) => ({
                  ...m,
                  timestampText: (m.timestampText || "")
                    .replace(/\s*(hôm nay|hôm qua)\b/gi, "")
                    .trim(),
                }))
              : [],
            presentation: {
              ...d.presentation,
              fontSize: d.presentation?.fontSize || DEFAULT_FONT_SIZE,
              fontFamily: d.presentation?.fontFamily || DEFAULT_FONT_FAMILY,
              chatBgColor: "#E2E9F1",
              headerColor: "#139BFE",
              customerBubbleColor: "#FFFFFF",
              shopBubbleColor: "#D5F0FF",
              showAvatar: true,
              showTimestamp: true,
            },
          }));
          const found =
            (savedActiveId && normalized.find((d) => d.id === savedActiveId)) ||
            normalized[0];
          setDrafts(normalized);
          setActiveDraft(found);
          if (found.messages.length > 0) {
            setShowProductPanel(true);
          }
        } else {
          const initial = createEmptyDraft("Bản nháp 1");
          await saveDraft(initial);
          await setActiveDraftId(initial.id);
          if (!active) return;
          setDrafts([initial]);
          setActiveDraft(initial);
        }
      } catch {
        // Fallback cleanly to in-memory draft if IndexedDB unavailable
      } finally {
        if (active) setHydrated(true);
      }
    }

    init();

    fetch("/api/ai/status")
      .then((res) => res.json())
      .then((data: { configured?: boolean; model?: string }) => {
        if (!active) return;
        setAiConfigured(Boolean(data.configured));
        if (data.model) setAiModel(data.model);
      })
      .catch(() => {
        // Ignore status check errors
      });

    return () => {
      active = false;
    };
  }, []);

  // Auto-save activeDraft to IndexedDB whenever it changes after hydration
  useEffect(() => {
    if (!hydrated) return;

    setSaveStatus("saving");
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);

    const snapshot = activeDraft;
    saveTimerRef.current = setTimeout(() => {
      saveDraft(snapshot)
        .then(() => setActiveDraftId(snapshot.id))
        .then(() => {
          setSaveStatus("saved");
          const now = new Date();
          setLastSavedTime(
            `${String(now.getHours()).padStart(2, "0")}:${String(
              now.getMinutes()
            ).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`
          );
        })
        .catch(() => {
          setSaveStatus("idle");
        });
    }, 200);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [activeDraft, hydrated]);

  const commitDraftUpdate = useCallback(
    (updater: (prev: DraftDocument) => DraftDocument) => {
      setActiveDraft((prev) => {
        const next = {
          ...updater(prev),
          updatedAt: Date.now(),
        };
        setDrafts((list) => {
          const exists = list.some((d) => d.id === next.id);
          const updatedList = exists
            ? list.map((d) => (d.id === next.id ? next : d))
            : [next, ...list];
          return [...updatedList].sort((a, b) => b.updatedAt - a.updatedAt);
        });
        return next;
      });
    },
    []
  );

  // Draft management handlers
  const handleSelectDraft = async (draftId: string) => {
    const target = drafts.find((d) => d.id === draftId);
    if (!target) return;
    setActiveDraft(target);
    await setActiveDraftId(target.id).catch(() => {});
  };

  const handleCreateNewDraft = async () => {
    const fresh = createEmptyDraft(`Bản nháp ${drafts.length + 1}`);
    await saveDraft(fresh).catch(() => {});
    await setActiveDraftId(fresh.id).catch(() => {});
    setDrafts((prev) => [fresh, ...prev]);
    setActiveDraft(fresh);
    setShowProductPanel(true);
  };

  const handleDuplicateDraft = async () => {
    const now = Date.now();
    const copy: DraftDocument = {
      ...activeDraft,
      id: createId("draft"),
      name: `${activeDraft.name} (Bản sao)`,
      messages: activeDraft.messages.map((m) => ({
        ...m,
        id: createId("msg"),
        images: m.images.map((s) => ({ ...s, id: createId("slot") })),
        reactions: m.reactions.map((r) => ({ ...r, id: createId("react") })),
      })),
      createdAt: now,
      updatedAt: now,
    };
    await saveDraft(copy).catch(() => {});
    await setActiveDraftId(copy.id).catch(() => {});
    setDrafts((prev) => [copy, ...prev]);
    setActiveDraft(copy);
  };

  const handleDeleteDraft = async () => {
    if (drafts.length <= 1) {
      const fresh = createEmptyDraft("Bản nháp 1");
      await deleteDraftFromDb(activeDraft.id).catch(() => {});
      await saveDraft(fresh).catch(() => {});
      await setActiveDraftId(fresh.id).catch(() => {});
      setDrafts([fresh]);
      setActiveDraft(fresh);
      return;
    }
    const remaining = drafts.filter((d) => d.id !== activeDraft.id);
    await deleteDraftFromDb(activeDraft.id).catch(() => {});
    const nextActive = remaining[0];
    await setActiveDraftId(nextActive.id).catch(() => {});
    setDrafts(remaining);
    setActiveDraft(nextActive);
  };

  // Product handler
  const handleUpdateProduct = (patch: Partial<ProductInfo>) => {
    commitDraftUpdate((prev) => ({
      ...prev,
      product: { ...prev.product, ...patch },
    }));
  };

  const handleUpdateSeedingType = (seedingType: string) => {
    commitDraftUpdate((prev) => ({
      ...prev,
      seedingType,
    }));
  };

  const handleToggleRealismOption = (option: string) => {
    const ABBREV_GROUP = [
      "Viết tắt trong câu 5% chữ",
      "Viết tắt trong câu 10% chữ",
      "Viết tắt trong câu 15% chữ",
      "Viết tắt trong câu 20% chữ",
    ];
    const TYPO_GROUP = [
      "Viết sai chính tả trong câu 5% chữ",
      "Viết sai chính tả trong câu 10% chữ",
      "Viết sai chính tả trong câu 15% chữ",
      "Viết sai chính tả trong câu 20% chữ",
    ];

    commitDraftUpdate((prev) => {
      const exists = prev.realismOptions.includes(option);
      if (exists) {
        return {
          ...prev,
          realismOptions: prev.realismOptions.filter((o) => o !== option),
        };
      }
      let next = [...prev.realismOptions];
      if (ABBREV_GROUP.includes(option)) {
        next = next.filter((o) => !ABBREV_GROUP.includes(o));
      }
      if (TYPO_GROUP.includes(option)) {
        next = next.filter((o) => !TYPO_GROUP.includes(o));
      }
      next.push(option);
      return {
        ...prev,
        realismOptions: next,
      };
    });
  };

  // Generate Dialogue
  const executeGenerateDialogue = async (mode: "replace" | "new-draft") => {
    if (isGeneratingDialogue) return;

    if (!activeDraft.seedingType.trim()) {
      setDialogueError("Vui lòng chọn dạng seeding mong muốn trước.");
      return;
    }

    setIsGeneratingDialogue(true);
    setDialogueError(null);
    setConfirmRegenerateOpen(false);

    const sourceDraft = activeDraft;
    const availableImages = assets.map((a) => ({
      id: a.id,
      name: a.name,
      label: a.label,
    }));

    try {
      const referenceImageSlices = sourceDraft.referenceImageDataUrl
        ? await splitTwoColumnChatImageIfDetected(
            sourceDraft.referenceImageDataUrl
          )
        : undefined;
      const res = await fetch("/api/ai/dialogue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product: sourceDraft.product,
          seedingType: sourceDraft.seedingType,
          desiredOutline: sourceDraft.desiredOutline,
          referenceImageDataUrl: sourceDraft.referenceImageDataUrl,
          referenceImageSlices,
          realismOptions: sourceDraft.realismOptions,
          customerName: sourceDraft.conversation.customerName,
          customerGender: sourceDraft.conversation.customerGender,
          shopCallName: sourceDraft.conversation.shopCallName,
          chatTitle: sourceDraft.conversation.chatTitleOverridden
            ? sourceDraft.conversation.chatTitle
            : sourceDraft.name,
          startTime: sourceDraft.conversation.startTime,
          messageCount: sourceDraft.messageCount,
          availableImages,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "MISSING_OPENAI_KEY") setAiConfigured(false);
        throw new Error(data.error || "Không thể tạo hội thoại lúc này.");
      }

      const convPatch = data.conversationPatch as Partial<ConversationSettings>;
      const newMessages = data.messages as ChatMessage[];
      const shortTypeLabel = sourceDraft.seedingType.replace(/^\d+\.\s*/, "");

      // Preserve user-entered customerName / chatTitle / startTime if already customized
      const mergeConversationPatch = (
        prevConv: ConversationSettings
      ): ConversationSettings => {
        const hasCustomCustomer =
          prevConv.customerName.trim().length > 0 &&
          prevConv.customerName.trim() !== "Khách hàng";
        const nextCustomer = hasCustomCustomer
          ? prevConv.customerName
          : convPatch.customerName || prevConv.customerName;
        const nextChatTitle = prevConv.chatTitleOverridden
          ? prevConv.chatTitle
          : nextCustomer;
        const nextStartTime =
          prevConv.startTime.trim() && prevConv.startTime.trim() !== "16:10"
            ? prevConv.startTime
            : convPatch.startTime || prevConv.startTime;

        return {
          ...prevConv,
          shopName: convPatch.shopName || prevConv.shopName,
          customerName: nextCustomer,
          chatTitle: nextChatTitle,
          startTime: nextStartTime,
        };
      };

      if (mode === "new-draft") {
        const now = Date.now();
        const newDraft: DraftDocument = {
          ...sourceDraft,
          id: createId("draft"),
          name: `${sourceDraft.product.productName.trim() || "Hội thoại"} - ${shortTypeLabel}`,
          conversation: mergeConversationPatch(sourceDraft.conversation),
          messages: newMessages,
          hasManualEdits: false,
          createdAt: now,
          updatedAt: now,
        };
        await saveDraft(newDraft).catch(() => {});
        await setActiveDraftId(newDraft.id).catch(() => {});
        setDrafts((prev) => [newDraft, ...prev]);
        setActiveDraft(newDraft);
      } else {
        commitDraftUpdate((prev) => ({
          ...prev,
          name:
            prev.name.startsWith("Bản nháp") &&
            (prev.product.productName.trim() ||
              prev.product.freeformDescription.trim())
              ? `${
                  prev.product.productName.trim() ||
                  prev.product.freeformDescription
                    .trim()
                    .split(/[\r\n,.]/)[0]
                    ?.slice(0, 28) ||
                  "Hội thoại"
                } - ${shortTypeLabel}`
              : prev.name,
          conversation: mergeConversationPatch(prev.conversation),
          messages: newMessages,
          hasManualEdits: false,
        }));
      }

      editorSectionRef.current?.scrollIntoView({ behavior: "smooth" });
    } catch (err) {
      setDialogueError(
        err instanceof Error
          ? err.message
          : "Lỗi kết nối khi tạo hội thoại. Bản nháp hiện tại vẫn được giữ nguyên."
      );
    } finally {
      setIsGeneratingDialogue(false);
    }
  };

  const handleRequestGenerateDialogue = () => {
    if (activeDraft.messages.length > 0 || activeDraft.hasManualEdits) {
      setConfirmRegenerateOpen(true);
    } else {
      void executeGenerateDialogue("replace");
    }
  };

  // Editor handlers
  const handleUpdateDraftName = (name: string) => {
    commitDraftUpdate((prev) => ({ ...prev, name }));
  };

  const handleUpdateConversation = (patch: Partial<ConversationSettings>) => {
    commitDraftUpdate((prev) => ({
      ...prev,
      conversation: { ...prev.conversation, ...patch },
    }));
  };

  const handleUpdatePresentation = (patch: Partial<PresentationSettings>) => {
    commitDraftUpdate((prev) => ({
      ...prev,
      presentation: { ...prev.presentation, ...patch },
    }));
  };

  const handleUploadAvatar = async (
    side: "customer" | "shop",
    file: File
  ) => {
    try {
      const asset = await readFileAsMediaAsset(
        file,
        side === "customer" ? "Avatar khách" : "Avatar shop"
      );
      await saveAsset(asset);
      setAssets((prev) => [...prev, asset]);
      handleUpdateConversation(
        side === "customer"
          ? { customerAvatarId: asset.id }
          : { shopAvatarId: asset.id }
      );
    } catch {
      // Ignore corrupt image file
    }
  };

  const handleUploadCustomFont = async (file: File, targetFontName?: string) => {
    try {
      const parsed = await readFontFileAsCustomFont(file, targetFontName);
      const existing = customFonts.find(
        (f) => f.name.toLowerCase() === parsed.name.toLowerCase()
      );
      const nextFont: CustomFont = existing
        ? {
            ...existing,
            fileName: parsed.fileName,
            dataUrl: parsed.dataUrl,
            createdAt: Date.now(),
          }
        : {
            id: createId("font"),
            name: parsed.name,
            fileName: parsed.fileName,
            dataUrl: parsed.dataUrl,
            createdAt: Date.now(),
          };
      await saveCustomFont(nextFont);
      setCustomFonts((prev) => {
        const filtered = prev.filter((f) => f.id !== nextFont.id);
        return [...filtered, nextFont];
      });
      handleUpdatePresentation({ fontFamily: nextFont.name });
    } catch {
      // Ignore unreadable font file
    }
  };

  const handleDeleteCustomFont = async (fontId: string) => {
    const target = customFonts.find((f) => f.id === fontId);
    await deleteCustomFontFromDb(fontId).catch(() => {});
    setCustomFonts((prev) => prev.filter((f) => f.id !== fontId));
    if (target && activeDraft.presentation.fontFamily === target.name) {
      handleUpdatePresentation({ fontFamily: DEFAULT_FONT_FAMILY });
    }
  };

  const handleAddMessage = (
    sender: SenderRole,
    insertIndex?: number,
    kind: MessageKind = "text"
  ) => {
    commitDraftUpdate((prev) => {
      const lastTime =
        prev.messages.length > 0
          ? prev.messages[
              insertIndex !== undefined
                ? Math.max(0, insertIndex - 1)
                : prev.messages.length - 1
            ]?.timestampText || prev.conversation.startTime
          : prev.conversation.startTime;

      const msg = createEmptyMessage({
        sender,
        kind,
        timestampText: lastTime,
        images:
          kind === "image"
            ? [createEmptyImageSlot("Chọn ảnh minh họa")]
            : kind === "album"
              ? [
                  createEmptyImageSlot("Chọn ảnh #1"),
                  createEmptyImageSlot("Chọn ảnh #2"),
                  createEmptyImageSlot("Chọn ảnh #3"),
                ]
              : [],
      });

      const next = [...prev.messages];
      if (insertIndex !== undefined) {
        next.splice(insertIndex, 0, msg);
      } else {
        next.push(msg);
      }
      return {
        ...prev,
        messages: next,
        hasManualEdits: true,
      };
    });
  };

  const handleUpdateMessage = (
    messageId: string,
    patch: Partial<ChatMessage>
  ) => {
    commitDraftUpdate((prev) => ({
      ...prev,
      messages: prev.messages.map((m) =>
        m.id === messageId ? { ...m, ...patch } : m
      ),
      hasManualEdits: true,
    }));
  };

  const handleDuplicateMessage = (messageId: string) => {
    commitDraftUpdate((prev) => {
      const idx = prev.messages.findIndex((m) => m.id === messageId);
      if (idx === -1) return prev;
      const orig = prev.messages[idx];
      const dup: ChatMessage = {
        ...orig,
        id: createId("msg"),
        images: orig.images.map((s) => ({ ...s, id: createId("slot") })),
        reactions: orig.reactions.map((r) => ({ ...r, id: createId("react") })),
      };
      const next = [...prev.messages];
      next.splice(idx + 1, 0, dup);
      return {
        ...prev,
        messages: next,
        hasManualEdits: true,
      };
    });
  };

  const handleDeleteMessage = (messageId: string) => {
    commitDraftUpdate((prev) => ({
      ...prev,
      messages: prev.messages.filter((m) => m.id !== messageId),
      hasManualEdits: true,
    }));
  };

  const handleMoveMessage = (
    fromIndex: number,
    toIndex: number,
    newSender?: SenderRole
  ) => {
    if (fromIndex === toIndex && !newSender) return;
    commitDraftUpdate((prev) => {
      if (
        fromIndex < 0 ||
        fromIndex >= prev.messages.length ||
        toIndex < 0 ||
        toIndex >= prev.messages.length
      ) {
        return prev;
      }
      const next = [...prev.messages];
      const [moved] = next.splice(fromIndex, 1);
      const updated = newSender ? { ...moved, sender: newSender } : moved;
      next.splice(toIndex, 0, updated);
      return {
        ...prev,
        messages: next,
        hasManualEdits: true,
      };
    });
  };

  const handleRecalculateTimes = () => {
    commitDraftUpdate((prev) => ({
      ...prev,
      messages: recalculateTimestamps(
        prev.messages,
        prev.conversation.startTime
      ),
      hasManualEdits: true,
    }));
  };

  const handleUploadSlotImage = async (
    messageId: string,
    slotId: string,
    file: File
  ) => {
    const asset = await readFileAsMediaAsset(file);
    await saveAsset(asset);
    setAssets((prev) => [...prev, asset]);
    commitDraftUpdate((prev) => ({
      ...prev,
      messages: prev.messages.map((m) => {
        if (m.id !== messageId) return m;
        return {
          ...m,
          images: m.images.map((slot) =>
            slot.id === slotId ? { ...slot, assetId: asset.id } : slot
          ),
        };
      }),
      hasManualEdits: true,
    }));
  };

  // Single-message AI rewrite flow
  const runRewriteRequest = async (
    messageId: string,
    instruction: string
  ) => {
    const target = activeDraft.messages.find((m) => m.id === messageId);
    if (!target) return;

    setRewriteModal({
      messageId,
      originalText: target.text,
      suggestedText: null,
      instruction,
      loading: true,
      error: null,
    });

    try {
      const res = await fetch("/api/ai/rewrite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product: activeDraft.product,
          customerGender: activeDraft.conversation.customerGender,
          shopCallName: activeDraft.conversation.shopCallName,
          targetMessageId: messageId,
          instruction,
          messages: activeDraft.messages.map((m) => ({
            id: m.id,
            sender: m.sender,
            kind: m.kind,
            text: m.text,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "MISSING_OPENAI_KEY") setAiConfigured(false);
        throw new Error(data.error || "Không thể viết lại tin nhắn lúc này.");
      }

      setRewriteModal((prev) =>
        prev && prev.messageId === messageId
          ? { ...prev, suggestedText: data.text, loading: false, error: null }
          : prev
      );
    } catch (err) {
      setRewriteModal((prev) =>
        prev && prev.messageId === messageId
          ? {
              ...prev,
              loading: false,
              error:
                err instanceof Error
                  ? err.message
                  : "Lỗi kết nối khi viết lại tin. Nội dung gốc vẫn được giữ nguyên.",
            }
          : prev
      );
    }
  };

  const handleApplyRewrite = () => {
    if (!rewriteModal || !rewriteModal.suggestedText) return;
    handleUpdateMessage(rewriteModal.messageId, {
      text: rewriteModal.suggestedText,
    });
    setRewriteModal(null);
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      {/* Top Studio Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-xs">
              <MessageSquareText className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold tracking-tight text-slate-900 sm:text-base">
                DZ AI AUTO TẠO SEEDING
              </h1>
              <p className="text-[11px] text-slate-500">
                Design by Thắng Đại Đế
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Save Status */}
            <div
              data-testid="save-status-badge"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600"
            >
              {saveStatus === "saving" ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin text-sky-600" />
                  Đang lưu...
                </>
              ) : (
                <>
                  <Save className="h-3 w-3 text-emerald-600" />
                  Đã lưu cục bộ {lastSavedTime ? `(${lastSavedTime})` : ""}
                </>
              )}
            </div>

            {/* Draft Selector */}
            <select
              aria-label="Chọn bản nháp"
              value={activeDraft.id}
              onChange={(e) => void handleSelectDraft(e.target.value)}
              className="max-w-48 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-sky-500"
            >
              {drafts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.messages.length} tin)
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void handleCreateNewDraft()}
              title="Tạo bản nháp mới"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FilePlus2 className="h-3.5 w-3.5" /> Mới
            </button>

            <button
              type="button"
              onClick={() => void handleDuplicateDraft()}
              title="Nhân đôi bản nháp"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Copy className="h-3.5 w-3.5" /> Nhân đôi
            </button>

            <button
              type="button"
              onClick={() => void handleDeleteDraft()}
              title="Xóa bản nháp hiện tại"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" /> Xóa
            </button>
          </div>
        </div>

        {/* Mobile Tab Bar (< lg) */}
        <div className="grid grid-cols-2 border-t border-slate-200 bg-slate-50 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileTab("edit")}
            className={`py-2.5 text-xs font-bold transition ${
              mobileTab === "edit"
                ? "border-b-2 border-sky-600 bg-white text-sky-700"
                : "text-slate-600"
            }`}
          >
            Chỉnh sửa ({activeDraft.messages.length})
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("preview")}
            className={`py-2.5 text-xs font-bold transition ${
              mobileTab === "preview"
                ? "border-b-2 border-sky-600 bg-white text-sky-700"
                : "text-slate-600"
            }`}
          >
            Xem trước
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1600px] p-4">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Column: Product/Ideas + Editor Table */}
          <div
            className={`space-y-4 lg:col-span-7 ${
              mobileTab === "edit" ? "block" : "hidden lg:block"
            }`}
          >
            {/* Collapsible Product & AI Panel */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => setShowProductPanel((prev) => !prev)}
                className="flex w-full items-center justify-between bg-white px-4 py-3 text-left transition hover:bg-slate-50"
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-indigo-600" />
                  <span className="text-sm font-bold text-slate-900">
                    Thông tin sản phẩm và dạng seeding mong muốn
                  </span>
                </div>
                {showProductPanel ? (
                  <ChevronUp className="h-4 w-4 text-slate-500" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-500" />
                )}
              </button>

              {showProductPanel && (
                <div className="border-t border-slate-200 p-3 sm:p-4">
                  <ProductAndIdeasPanel
                    draft={activeDraft}
                    assetsMap={assetsMap}
                    aiConfigured={aiConfigured}
                    aiModel={aiModel}
                    isGeneratingDialogue={isGeneratingDialogue}
                    dialogueError={dialogueError}
                    onUpdateProduct={handleUpdateProduct}
                    onUpdateSeedingType={handleUpdateSeedingType}
                    onUpdateDesiredOutline={(desiredOutline) =>
                      commitDraftUpdate((prev) => ({
                        ...prev,
                        desiredOutline,
                      }))
                    }
                    onUpdateReferenceImage={(referenceImageDataUrl) =>
                      commitDraftUpdate((prev) => ({
                        ...prev,
                        referenceImageDataUrl,
                      }))
                    }
                    onToggleRealismOption={handleToggleRealismOption}
                    onUpdateDraftName={handleUpdateDraftName}
                    onUpdateConversation={handleUpdateConversation}
                    onUploadAvatar={handleUploadAvatar}
                    onUpdateMessageCount={(count) =>
                      commitDraftUpdate((prev) => ({
                        ...prev,
                        messageCount: count,
                      }))
                    }
                    onGenerateDialogue={handleRequestGenerateDialogue}
                  />
                </div>
              )}
            </div>

            {/* Editor Table */}
            <div ref={editorSectionRef}>
              <EditorTablePanel
                draft={activeDraft}
                assets={assets}
                assetsMap={assetsMap}
                rewritingMessageId={
                  rewriteModal?.loading ? rewriteModal.messageId : null
                }
                onAddMessage={handleAddMessage}
                onUpdateMessage={handleUpdateMessage}
                onDuplicateMessage={handleDuplicateMessage}
                onDeleteMessage={handleDeleteMessage}
                onMoveMessage={handleMoveMessage}
                onRecalculateTimes={handleRecalculateTimes}
                onUploadSlotImage={handleUploadSlotImage}
                onRewriteMessage={(msgId) => void runRewriteRequest(msgId, "")}
              />
            </div>

            {/* Trình bày & Xuất ảnh PNG (dưới bảng biên tập) */}
            <PresentationAndExportPanel
              draft={activeDraft}
              pages={pages}
              assetsMap={assetsMap}
              customFonts={customFonts}
              exportRefs={exportRefs}
              onUpdatePresentation={handleUpdatePresentation}
              onUploadCustomFont={handleUploadCustomFont}
              onDeleteCustomFont={handleDeleteCustomFont}
            />
          </div>

          {/* Right Column: Pure Visual Live Preview */}
          <div
            className={`lg:col-span-5 ${
              mobileTab === "preview" ? "block" : "hidden lg:block"
            }`}
          >
            <div className="lg:sticky lg:top-20">
              <LivePreviewPanel
                draft={activeDraft}
                pages={pages}
                assetsMap={assetsMap}
              />
            </div>
          </div>
        </div>
      </main>

      {/* Offscreen 1:1 Unscaled Canvases for Exact Pixel PNG Export */}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          left: "-20000px",
          top: "0",
          pointerEvents: "none",
          zIndex: -10,
        }}
      >
        {pages.map((page) => (
          <ExportPageCanvas
            key={page.pageIndex}
            ref={(el) => {
              exportRefs.current[page.pageIndex] = el;
            }}
            page={page}
            conversation={activeDraft.conversation}
            presentation={activeDraft.presentation}
            assetsMap={assetsMap}
          />
        ))}
      </div>

      {/* Regenerate Confirmation Modal */}
      {confirmRegenerateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Hội thoại hiện tại đã có nội dung
            </h3>
            <p className="mt-1.5 text-sm text-slate-600">
              Bạn muốn tạo một bản nháp mới để giữ lại các chỉnh sửa hiện tại, hay thay thế trực tiếp bảng đang mở?
            </p>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRegenerateOpen(false)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void executeGenerateDialogue("new-draft")}
                className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Tạo bản mới (giữ bản cũ)
              </button>
              <button
                type="button"
                onClick={() => void executeGenerateDialogue("replace")}
                className="rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
              >
                Thay bản hiện tại
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Single-Message Rewrite Preview Modal */}
      {rewriteModal && (
        <div
          data-testid="rewrite-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Sparkles className="h-4 w-4 text-indigo-600" />
                Viết lại tin nhắn này
              </h3>
              <button
                type="button"
                onClick={() => setRewriteModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <span className="font-semibold text-slate-500">
                  Nội dung hiện tại:
                </span>
                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">
                  {rewriteModal.originalText || "(Trống)"}
                </p>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Ghi chú thêm cho AI (tùy chọn)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={rewriteModal.instruction}
                    onChange={(e) =>
                      setRewriteModal((prev) =>
                        prev ? { ...prev, instruction: e.target.value } : prev
                      )
                    }
                    placeholder="Ví dụ: Ngắn gọn hơn, thân thiện hơn..."
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    disabled={rewriteModal.loading}
                    onClick={() =>
                      void runRewriteRequest(
                        rewriteModal.messageId,
                        rewriteModal.instruction
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        rewriteModal.loading ? "animate-spin" : ""
                      }`}
                    />
                    Thử lại
                  </button>
                </div>
              </div>

              {rewriteModal.loading && (
                <div className="flex items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50 p-3 text-indigo-700">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Đang viết lại theo ngữ cảnh hội thoại...
                </div>
              )}

              {rewriteModal.error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{rewriteModal.error}</span>
                </div>
              )}

              {rewriteModal.suggestedText && !rewriteModal.loading && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                  <span className="font-semibold text-emerald-800">
                    Đề xuất thay thế:
                  </span>
                  <textarea
                    rows={3}
                    value={rewriteModal.suggestedText}
                    onChange={(e) =>
                      setRewriteModal((prev) =>
                        prev ? { ...prev, suggestedText: e.target.value } : prev
                      )
                    }
                    className="mt-1.5 w-full rounded-xl border border-emerald-300 bg-white p-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500"
                  />
                </div>
              )}
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRewriteModal(null)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Giữ nguyên câu cũ
              </button>
              <button
                type="button"
                disabled={!rewriteModal.suggestedText || rewriteModal.loading}
                onClick={handleApplyRewrite}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                Áp dụng vào tin này
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
