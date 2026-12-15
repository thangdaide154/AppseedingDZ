export type SenderRole = "customer" | "shop";
export type MessageKind = "text" | "image" | "album";
export type ExportMode = "single" | "double";
export type CustomerGender = "auto" | "anh" | "chi" | "ban" | "co" | "chu" | "bac";

export interface ProductInfo {
  productName: string;
  facts: string[];
  freeformDescription: string;
  brandOrShop: string;
  features: string;
  priceAndPromo: string;
  warrantyAndShipping: string;
  targetAudience: string;
  addressingStyle: string;
  contentGoal: string;
  avoidances: string;
}

export interface MediaAsset {
  id: string;
  name: string;
  mimeType: string;
  label: string;
  dataUrl: string;
  width: number;
  height: number;
  createdAt: number;
}

export interface SeedingIdea {
  id: string;
  title: string;
  context: string;
  customerNeed: string;
  sampleOpening: string;
  isCustom?: boolean;
}

export interface ReactionItem {
  id: string;
  emoji: string;
  count: number;
  visible: boolean;
}

export interface MessageImageSlot {
  id: string;
  assetId?: string;
  placeholderText: string;
  caption: string;
}

export interface ChatMessage {
  id: string;
  sender: SenderRole;
  kind: MessageKind;
  text: string;
  images: MessageImageSlot[];
  timestampText: string;
  showTime: boolean;
  reactions: ReactionItem[];
  pageBreakAfter: boolean;
}

export interface PresentationSettings {
  chatBgColor: string;
  headerColor: string;
  customerBubbleColor: string;
  shopBubbleColor: string;
  fontSize: number;
  fontFamily: string;
  showAvatar: boolean;
  showTimestamp: boolean;
  exportMode: ExportMode;
}

export interface ConversationSettings {
  chatTitle: string;
  chatTitleOverridden: boolean;
  customerName: string;
  customerGender: CustomerGender;
  shopName: string;
  shopCallName: string;
  customerAvatarId?: string;
  shopAvatarId?: string;
  startDate: string;
  startTime: string;
}

export interface DraftDocument {
  id: string;
  name: string;
  product: ProductInfo;
  seedingType: string;
  desiredOutline: string;
  referenceImageDataUrl?: string;
  realismOptions: string[];
  ideas: SeedingIdea[];
  selectedIdeaId: string | null;
  customIdea: SeedingIdea;
  useCustomIdea: boolean;
  messageCount: number;
  conversation: ConversationSettings;
  messages: ChatMessage[];
  presentation: PresentationSettings;
  productImageIds: string[];
  hasManualEdits: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface CustomFont {
  id: string;
  name: string;
  fileName: string;
  dataUrl: string;
  createdAt: number;
}

export interface AvailableImageSummary {
  id: string;
  name: string;
  label: string;
}

export interface ExportValidationIssue {
  messageIndex: number;
  messageId: string;
  reason: string;
}

export interface DisplayChunk {
  chunkId: string;
  messageId: string;
  sender: SenderRole;
  kind: MessageKind;
  text: string;
  isContinuation: boolean;
  hasMoreAfter: boolean;
  images: MessageImageSlot[];
  timestampText: string;
  showTime: boolean;
  reactions: ReactionItem[];
  showAvatar: boolean;
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
}

export interface FrameLayout {
  frameIndex: number;
  chunks: DisplayChunk[];
}

export interface ExportPageLayout {
  pageIndex: number;
  frames: FrameLayout[];
}
