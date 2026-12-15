import type {
  ChatMessage,
  DraftDocument,
  MessageImageSlot,
  ProductInfo,
  ReactionItem,
  SeedingIdea,
} from "@/types/seeding";

export const SEEDING_TYPES = [
  "Xác nhận đã nhận hàng và cảm ơn shop",
  "Phản hồi sau sử dụng và cảm ơn shop",
  "Góp ý một điểm chưa ưng, ghi nhận điểm dùng tốt",
  "Chia sẻ trải nghiệm với một tính năng nổi bật",
  "So sánh với sản phẩm cùng loại trên thị trường rồi đặt hàng",
  "So sánh với cách làm hoặc giải pháp thay thế rồi đặt hàng",
  "So sánh giá và quyền lợi giữa các kênh mua rồi đặt hàng",
  "Từ phân vân trước mua đến tìm được mẫu phù hợp rồi đặt hàng",
  "Phản hồi về cách shop hỗ trợ sau mua",
  "Khách quay lại mua thêm hoặc giới thiệu người thân",
] as const;

export const REALISM_OPTIONS = [
  "Viết tắt trong câu 5% chữ",
  "Viết tắt trong câu 10% chữ",
  "Viết tắt trong câu 15% chữ",
  "Viết tắt trong câu 20% chữ",
  "Viết sai chính tả trong câu 5% chữ",
  "Viết sai chính tả trong câu 10% chữ",
  "Viết sai chính tả trong câu 15% chữ",
  "Viết sai chính tả trong câu 20% chữ",
  "Viết sai dấu",
  "Viết sai khoảng cách các chữ",
  "Thêm emoji",
  "Thả cảm xúc",
  "Tán ngẫu lại shop",
  "Sử dụng 1 số từ teencode",
  "Đặt hàng (khách để lại địa chỉ + SĐT)",
] as const;

export const CUSTOMER_GENDER_OPTIONS = [
  { value: "auto", label: "Tự động theo tên" },
  { value: "anh", label: "Nam (gọi Anh)" },
  { value: "chi", label: "Nữ (gọi Chị)" },
  { value: "ban", label: "Trung tính (gọi Bạn)" },
  { value: "co", label: "Cô (lớn tuổi)" },
  { value: "chu", label: "Chú (lớn tuổi)" },
  { value: "bac", label: "Bác (lớn tuổi)" },
] as const;

export const DEFAULT_FONT_FAMILY = "Be Vietnam Pro";
export const DEFAULT_FONT_SIZE = 30;

export const BUILTIN_FONT_OPTIONS = [
  { value: "Be Vietnam Pro", label: "Be Vietnam Pro (Mặc định)" },
  {
    value: "iOS (SF Pro / SF UI)",
    label: "iOS — SF Pro Text, SF Pro Display, SF UI Text, SF UI Display",
  },
  { value: "SF Pro Text", label: "iOS — SF Pro Text" },
  { value: "SF Pro Display", label: "iOS — SF Pro Display" },
  { value: "SF UI Text", label: "iOS — SF UI Text" },
  { value: "SF UI Display", label: "iOS — SF UI Display" },
  { value: "Roboto", label: "Android — Roboto" },
  { value: "Open Sans", label: "Open Sans" },
  { value: "Montserrat", label: "Montserrat" },
  { value: "Inter", label: "Inter" },
  { value: "Nunito", label: "Nunito" },
  { value: "Arial", label: "Arial (Hệ thống)" },
  { value: "Times New Roman", label: "Times New Roman (Có chân)" },
  { value: "Tahoma", label: "Tahoma (Hệ thống)" },
] as const;

export function buildFontFamilyCss(fontFamily?: string): string {
  const clean = (fontFamily ?? "").trim() || DEFAULT_FONT_FAMILY;
  const escaped = clean.replace(/["'\\]/g, "");
  if (clean === "iOS (SF Pro / SF UI)") {
    return `-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', 'SF UI Text', 'SF UI Display', 'Inter', system-ui, sans-serif`;
  }
  if (
    clean === "SF Pro Text" ||
    clean === "SF Pro Display" ||
    clean === "SF UI Text" ||
    clean === "SF UI Display"
  ) {
    return `'${escaped}', -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', 'SF UI Text', 'SF UI Display', 'Inter', system-ui, sans-serif`;
  }
  if (clean === "Times New Roman") {
    return `'Times New Roman', Georgia, serif`;
  }
  return `'${escaped}', 'Be Vietnam Pro', system-ui, -apple-system, sans-serif`;
}

export function createId(prefix = "id"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createDefaultProductInfo(): ProductInfo {
  return {
    productName: "",
    facts: [""],
    freeformDescription: "",
    brandOrShop: "",
    features: "",
    priceAndPromo: "",
    warrantyAndShipping: "",
    targetAudience: "",
    addressingStyle: "Shop em - Anh/Chị",
    contentGoal: "Tư vấn chốt đơn tự nhiên",
    avoidances: "",
  };
}

export function createDefaultCustomIdea(): SeedingIdea {
  return {
    id: "custom_idea",
    title: "",
    context: "",
    customerNeed: "",
    sampleOpening: "",
    isCustom: true,
  };
}

export function createEmptyReaction(emoji = "❤️", count = 1): ReactionItem {
  return {
    id: createId("react"),
    emoji,
    count,
    visible: true,
  };
}

export function createEmptyImageSlot(placeholderText = "Chọn ảnh minh họa"): MessageImageSlot {
  return {
    id: createId("slot"),
    placeholderText,
    caption: "",
  };
}

export function createEmptyMessage(
  overrides: Partial<ChatMessage> = {}
): ChatMessage {
  return {
    id: createId("msg"),
    sender: "customer",
    kind: "text",
    text: "",
    images: [],
    timestampText: "16:10",
    showTime: true,
    reactions: [],
    pageBreakAfter: false,
    ...overrides,
  };
}

export function createEmptyDraft(name = "Bản nháp mới"): DraftDocument {
  const now = Date.now();
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: createId("draft"),
    name,
    product: createDefaultProductInfo(),
    seedingType: SEEDING_TYPES[0],
    desiredOutline: "",
    realismOptions: [],
    ideas: [],
    selectedIdeaId: null,
    customIdea: createDefaultCustomIdea(),
    useCustomIdea: false,
    messageCount: 8,
    conversation: {
      chatTitle: "Khách hàng",
      chatTitleOverridden: false,
      customerName: "Khách hàng",
      customerGender: "auto",
      shopName: "Shop",
      shopCallName: "",
      startDate: today,
      startTime: "16:10",
    },
    messages: [],
    presentation: {
      chatBgColor: "#E2E9F1",
      headerColor: "#139BFE",
      customerBubbleColor: "#FFFFFF",
      shopBubbleColor: "#D5F0FF",
      fontSize: DEFAULT_FONT_SIZE,
      fontFamily: DEFAULT_FONT_FAMILY,
      showAvatar: true,
      showTimestamp: true,
      exportMode: "double",
    },
    productImageIds: [],
    hasManualEdits: false,
    createdAt: now,
    updatedAt: now,
  };
}

export function hasProductRequirements(product: ProductInfo): boolean {
  if (product.freeformDescription.trim().length > 0) {
    return true;
  }
  const hasName = product.productName.trim().length > 0;
  const hasFact =
    product.facts.some((f) => f.trim().length > 0) ||
    product.features.trim().length > 0 ||
    product.priceAndPromo.trim().length > 0 ||
    product.warrantyAndShipping.trim().length > 0;
  return hasName && hasFact;
}

export function slugifyVietnamese(input: string): string {
  const normalized = input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "hoi-thoai-seeding";
}

export function recalculateTimestamps(
  messages: ChatMessage[],
  startTime: string
): ChatMessage[] {
  const match = /^(\d{1,2}):(\d{2})$/.exec(startTime.trim());
  let totalMinutes = match
    ? Math.min(23, Math.max(0, Number(match[1]))) * 60 +
      Math.min(59, Math.max(0, Number(match[2])))
    : 16 * 60 + 10;

  return messages.map((msg, idx) => {
    if (idx > 0) {
      const prev = messages[idx - 1];
      totalMinutes += prev.sender === msg.sender ? 1 : 2;
    }
    const hh = Math.floor(totalMinutes / 60) % 24;
    const mm = totalMinutes % 60;
    const formatted = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
    return {
      ...msg,
      timestampText: formatted,
    };
  });
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "KH";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
