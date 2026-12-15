import dns from "node:dns";
import OpenAI from "openai";
import { z } from "zod";
import type {
  AvailableImageSummary,
  ChatMessage,
  ConversationSettings,
  ProductInfo,
  SeedingIdea,
} from "@/types/seeding";
import { createId, hasProductRequirements } from "@/lib/defaults";

dns.setDefaultResultOrder("ipv4first");

export class AiServiceError extends Error {
  code: string;
  status: number;

  constructor(message: string, code = "AI_ERROR", status = 500) {
    super(message);
    this.name = "AiServiceError";
    this.code = code;
    this.status = status;
  }
}

function sanitizeOpenAiKey(raw: string | undefined): string {
  return (raw ?? "").replace(/\s+/g, "").replace(/^["']|["']$/g, "");
}

function redactSecrets(text: string): string {
  return text
    .replace(/Bearer\s+[^\s]+/gi, "Bearer [REDACTED]")
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, "sk-[REDACTED]");
}

export function formatAiRouteError(
  err: unknown,
  prefix: string
): { status: number; body: { error: string; code: string } } {
  if (err instanceof AiServiceError) {
    return {
      status: err.status,
      body: { error: err.message, code: err.code },
    };
  }
  const message =
    err instanceof Error
      ? redactSecrets(err.message)
      : "Không thể kết nối OpenAI lúc này. Vui lòng thử lại.";
  const cause =
    err && typeof err === "object" && "cause" in err
      ? (err as { cause?: unknown }).cause
      : undefined;
  const causeCode =
    cause && typeof cause === "object" && "code" in cause
      ? String((cause as { code?: unknown }).code ?? "")
      : "";
  const causeMessage =
    cause instanceof Error
      ? redactSecrets(cause.message)
      : cause && typeof cause === "object" && "message" in cause
        ? redactSecrets(String((cause as { message?: unknown }).message ?? ""))
        : "";
  const detail = [causeCode, causeMessage].filter(Boolean).join(" - ");
  const fullMessage = detail ? `${prefix}: ${message} (${detail})` : `${prefix}: ${message}`;
  return {
    status: 500,
    body: { error: fullMessage, code: "AI_REQUEST_FAILED" },
  };
}

export function getOpenAiConfig(): { configured: boolean; model: string } {
  const apiKey = sanitizeOpenAiKey(process.env.OPENAI_API_KEY);
  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
  return {
    configured: apiKey.length > 0,
    model,
  };
}

function getOpenAiClient(preferVision = false): { client: OpenAI; model: string } {
  const apiKey = sanitizeOpenAiKey(process.env.OPENAI_API_KEY);
  const defaultModel = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
  const model = preferVision
    ? process.env.OPENAI_VISION_MODEL?.trim() || "gpt-4o"
    : defaultModel;

  if (!apiKey) {
    throw new AiServiceError(
      "Chưa cấu hình OPENAI_API_KEY trên máy chủ. Hãy thêm OPENAI_API_KEY vào biến môi trường rồi khởi động lại máy chủ để dùng tính năng AI.",
      "MISSING_OPENAI_KEY",
      400
    );
  }

  if (!/^[\x21-\x7E]+$/.test(apiKey)) {
    throw new AiServiceError(
      "OPENAI_API_KEY trên máy chủ chứa ký tự không hợp lệ. Vui lòng kiểm tra và dán lại đúng mã khóa (không kèm dấu ngoặc hay ký tự lạ).",
      "INVALID_OPENAI_KEY",
      400
    );
  }

  return {
    client: new OpenAI({
      apiKey,
      timeout: 45_000,
      maxRetries: 2,
    }),
    model,
  };
}

export const ProductInfoSchema = z.object({
  productName: z.string().trim().default(""),
  facts: z.array(z.string()).default([]),
  freeformDescription: z.string().default(""),
  brandOrShop: z.string().default(""),
  features: z.string().default(""),
  priceAndPromo: z.string().default(""),
  warrantyAndShipping: z.string().default(""),
  targetAudience: z.string().default(""),
  addressingStyle: z.string().default("Shop em - Anh/Chị"),
  contentGoal: z.string().default("Tư vấn chốt đơn tự nhiên"),
  avoidances: z.string().default(""),
});

export function buildProductContextText(product: ProductInfo): string {
  const lines: string[] = [];
  if (product.productName.trim()) {
    lines.push(`Tên sản phẩm: ${product.productName.trim()}`);
  }
  const cleanFacts = product.facts.map((f) => f.trim()).filter(Boolean);
  if (cleanFacts.length > 0) {
    lines.push(`Dữ kiện sản phẩm:\n- ${cleanFacts.join("\n- ")}`);
  }
  if (product.freeformDescription.trim()) {
    lines.push(`Thông tin sản phẩm:\n${product.freeformDescription.trim()}`);
  }
  if (product.brandOrShop.trim()) {
    lines.push(`Thương hiệu / Shop: ${product.brandOrShop.trim()}`);
  }
  if (product.features.trim()) {
    lines.push(`Tính năng: ${product.features.trim()}`);
  }
  if (product.priceAndPromo.trim()) {
    lines.push(`Giá và ưu đãi: ${product.priceAndPromo.trim()}`);
  } else {
    lines.push(`Giá và ưu đãi: (Chưa cung cấp — không được tự bịa giá)`);
  }
  if (product.warrantyAndShipping.trim()) {
    lines.push(`Bảo hành / Giao hàng: ${product.warrantyAndShipping.trim()}`);
  } else {
    lines.push(`Bảo hành / Giao hàng: (Chưa cung cấp — không được tự bịa thời hạn/chính sách)`);
  }
  if (product.targetAudience.trim()) {
    lines.push(`Nhóm khách hàng: ${product.targetAudience.trim()}`);
  }
  if (
    product.addressingStyle.trim() &&
    product.addressingStyle.trim() !== "Shop em - Anh/Chị"
  ) {
    lines.push(`Cách xưng hô: ${product.addressingStyle.trim()}`);
  }
  if (product.contentGoal.trim()) {
    lines.push(`Mục tiêu nội dung: ${product.contentGoal.trim()}`);
  }
  if (product.avoidances.trim()) {
    lines.push(`Điều cần tránh: ${product.avoidances.trim()}`);
  }
  return lines.join("\n");
}

function isPublicHttpUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.endsWith(".local") ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function extractMetaTag(html: string, attrName: string, attrValue: string): string {
  const re = new RegExp(
    `<meta[^>]*${attrName}=["']${attrValue}["'][^>]*content=["']([^"']+)["'][^>]*>|<meta[^>]*content=["']([^"']+)["'][^>]*${attrName}=["']${attrValue}["'][^>]*>`,
    "i"
  );
  const match = re.exec(html);
  return (match?.[1] || match?.[2] || "").replace(/\s+/g, " ").trim();
}

async function enrichProductContextWithPublicLinks(
  product: ProductInfo
): Promise<string> {
  const baseText = buildProductContextText(product);
  const urls = Array.from(
    new Set(
      (product.freeformDescription.match(/https?:\/\/[^\s"'<>]+/gi) ?? []).slice(
        0,
        2
      )
    )
  ).filter(isPublicHttpUrl);

  if (urls.length === 0) return baseText;

  const extracted: string[] = [];
  await Promise.all(
    urls.map(async (url) => {
      try {
        const res = await fetch(url, {
          signal: AbortSignal.timeout(3500),
          headers: { "User-Agent": "SeedingChatStudio/1.0" },
        });
        if (!res.ok) return;
        const ctype = res.headers.get("content-type") || "";
        if (!ctype.includes("text/html") && !ctype.includes("text/plain")) return;
        const html = (await res.text()).slice(0, 120000);
        const titleMatch = /<title[^>]*>([^<]+)<\/title>/i.exec(html);
        const title =
          extractMetaTag(html, "property", "og:title") ||
          titleMatch?.[1]?.replace(/\s+/g, " ").trim() ||
          "";
        const desc =
          extractMetaTag(html, "property", "og:description") ||
          extractMetaTag(html, "name", "description") ||
          "";
        if (title || desc) {
          extracted.push(
            `Thông tin đọc được từ link (${url}):${title ? `\n- Tiêu đề: ${title}` : ""}${desc ? `\n- Mô tả: ${desc}` : ""}`
          );
        }
      } catch {
        // Bỏ qua nếu trang chặn bot hoặc quá thời gian chờ
      }
    })
  );

  if (extracted.length === 0) {
    return `${baseText}\nLưu ý: Nếu chỉ có đường link sản phẩm mà không đọc được chi tiết bên trong, không được tự bịa thông số hay giá bán; hãy cho Shop hỏi lại hoặc xác nhận thêm với khách.`;
  }
  return `${baseText}\n\n${extracted.join("\n\n")}`;
}

const IdeasResponseSchema = z.object({
  ideas: z
    .array(
      z.object({
        title: z.string().trim().min(1),
        context: z.string().trim().min(1),
        customerNeed: z.string().trim().min(1),
        sampleOpening: z.string().trim().min(1),
      })
    )
    .length(3),
});

export async function generateIdeasFromOpenAI(
  product: ProductInfo
): Promise<SeedingIdea[]> {
  const { client, model } = getOpenAiClient();
  const productText = buildProductContextText(product);

  const completion = await client.chat.completions.create({
    model,
    temperature: 0.7,
    messages: [
      {
        role: "system",
        content: [
          "Bạn là chuyên gia chiến lược nội dung seeding thương mại điện tử tại Việt Nam.",
          "Nhiệm vụ: Đề xuất đúng 3 hướng nội dung hội thoại khách hàng - shop KHÁC NHAU rõ rệt dựa trên dữ kiện sản phẩm được cung cấp.",
          "Quy tắc bắt buộc:",
          "1. Viết tiếng Việt tự nhiên, đời thường, sát nhu cầu mua sắm thật.",
          "2. 3 ý tưởng phải đại diện 3 góc tiếp cận khác nhau (ví dụ: Tư vấn trước mua, Giải đáp băn khoăn/so sánh chế độ, Hướng dẫn sử dụng/chăm sóc sau mua).",
          "3. Chỉ bám đúng tên sản phẩm, tính năng và dữ kiện đã nhập; tuyệt đối không tự bịa giá bán, thời hạn bảo hành, số liệu chưa có hay lời hứa chữa bệnh.",
          "4. Trả về đúng cấu trúc JSON theo schema.",
        ].join("\n"),
      },
      {
        role: "user",
        content: `Thông tin sản phẩm:\n${productText}\n\nHãy đề xuất 3 ý tưởng seeding khác nhau.`,
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "seeding_ideas_response",
        strict: true,
        schema: {
          type: "object",
          additionalProperties: false,
          required: ["ideas"],
          properties: {
            ideas: {
              type: "array",
              minItems: 3,
              maxItems: 3,
              items: {
                type: "object",
                additionalProperties: false,
                required: ["title", "context", "customerNeed", "sampleOpening"],
                properties: {
                  title: { type: "string" },
                  context: { type: "string" },
                  customerNeed: { type: "string" },
                  sampleOpening: { type: "string" },
                },
              },
            },
          },
        },
      },
    },
  });

  const raw = completion.choices[0]?.message?.content;
  if (!raw) {
    throw new AiServiceError("OpenAI không trả về dữ liệu ý tưởng.", "EMPTY_AI_RESPONSE", 502);
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    throw new AiServiceError("Dữ liệu ý tưởng từ AI không đúng định dạng JSON.", "INVALID_JSON", 502);
  }

  const validated = IdeasResponseSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new AiServiceError(
      "Kết quả ý tưởng từ AI thiếu trường bắt buộc hoặc không đủ 3 ý tưởng.",
      "INVALID_SCHEMA",
      502
    );
  }

  return validated.data.ideas.map((idea) => ({
    id: createId("idea"),
    title: idea.title,
    context: idea.context,
    customerNeed: idea.customerNeed,
    sampleOpening: idea.sampleOpening,
  }));
}

export const SeedingIdeaInputSchema = z.object({
  id: z.string().default("idea"),
  title: z.string().trim().default("Ý tưởng seeding"),
  context: z.string().trim().min(1, "Vui lòng nhập ý tưởng seeding."),
  customerNeed: z.string().trim().default(""),
  sampleOpening: z.string().default(""),
});

export const AvailableImageSummarySchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  label: z.string(),
});

const REALISM_INSTRUCTION_MAP: Record<string, string> = {
  "Viết tắt trong câu 5% chữ":
    "Dùng viết tắt kiểu chat tiếng Việt tự nhiên ở khoảng 5% số chữ trong câu (ví dụ: ko, dc, đc, ntn, sp, ib, a/c, mn), giữ câu rõ nghĩa.",
  "Viết tắt trong câu 10% chữ":
    "Dùng viết tắt kiểu chat tiếng Việt tự nhiên ở khoảng 10% số chữ trong câu (ví dụ: ko, dc, đc, ntn, sp, ib, a/c, mn), giữ câu rõ nghĩa.",
  "Viết tắt trong câu 15% chữ":
    "Dùng viết tắt kiểu chat tiếng Việt tự nhiên ở khoảng 15% số chữ trong câu (ví dụ: ko, dc, đc, ntn, sz, sp, ib, a/c, mn, shop->s), vẫn dễ đọc.",
  "Viết tắt trong câu 20% chữ":
    "Dùng viết tắt kiểu chat tiếng Việt tự nhiên ở khoảng 20% số chữ trong câu (ví dụ: ko, k, dc, đc, ntn, sz, sp, ib, a/c, mn, r, b), vẫn đọc hiểu rõ ràng.",
  "Viết sai chính tả trong câu 5% chữ":
    "Khoảng 5% chữ (chủ yếu phía Khách) có lỗi gõ phím nhẹ kiểu nhắn điện thoại (ví dụ: nhầm i/y, s/x nhẹ hoặc gõ thiếu 1 ký tự nhỏ), tuyệt đối không làm sai tên sản phẩm hay số liệu.",
  "Viết sai chính tả trong câu 10% chữ":
    "Khoảng 10% chữ (chủ yếu phía Khách) có lỗi gõ phím nhẹ tự nhiên trên điện thoại (lệch 1 ký tự nhỏ như 'zậy', 'tư vân', 'đc hong'), vẫn dễ hiểu và không sai tên sản phẩm.",
  "Viết sai chính tả trong câu 15% chữ":
    "Khoảng 15% chữ (chủ yếu phía Khách) mang nét gõ vội trên điện thoại (lỗi gõ phím nhẹ nhưng vẫn đọc hiểu ngay, không làm sai tên sản phẩm hay chính sách).",
  "Viết sai chính tả trong câu 20% chữ":
    "Khoảng 20% chữ (chủ yếu phía Khách) mang nét gõ nhanh tự nhiên như người dùng thật (sai chính tả nhẹ kiểu chat tay), vẫn hiểu trọn ý, không làm sai tên sản phẩm.",
  "Viết sai dấu":
    "Thỉnh thoảng (nhất là phía Khách) gõ nhầm hoặc thiếu nhẹ dấu thanh tiếng Việt ở vài từ (ví dụ hỏi/ngã hoặc quên dấu ở 1-2 chữ), vẫn đọc hiểu tự nhiên.",
  "Viết sai khoảng cách các chữ":
    "Thỉnh thoảng gõ dính 2 chữ liền nhau hoặc dư khoảng trắng nhẹ giữa từ/dấu câu kiểu bấm nhanh trên điện thoại.",
  "Thêm emoji":
    "Chèn thêm các emoji phù hợp, tự nhiên vào một số tin nhắn của Khách và Shop.",
  "Thả cảm xúc":
    "Gắn thêm thả cảm xúc (reactions như ❤️ hoặc 👍 với count: 1) vào 1-2 tin nhắn phù hợp.",
  "Tán ngẫu lại shop":
    "Cho Khách trò chuyện, tán gẫu thêm đôi câu đời thường thân thiện với shop (bắt chuyện nhẹ, hỏi thăm hoặc chia sẻ vui ngắn gọn) để mạch chat tự nhiên như người thật.",
  "Sử dụng 1 số từ teencode":
    "Xen kẽ tự nhiên một số từ teencode / cách nhắn trẻ trung phổ biến trên mạng Việt Nam (ví dụ: 'hông', 'zậy', 'okila', 'xịn xò', 'j v', 'ukm', 'hem', 'iu') chủ yếu ở phía Khách với mức vừa phải, dễ hiểu.",
  "Đặt hàng (khách để lại địa chỉ + SĐT)":
    "Ở phần gần cuối hội thoại, cho Khách chủ động chốt đặt hàng và nhắn rõ địa chỉ giao hàng thật tại Việt Nam (số nhà/ngõ/thôn, tên đường/làng, phường/xã, quận/huyện, tỉnh/thành phố cụ thể có thật ngoài đời; nếu tiêu đề/dàn ý có nhắc tên tỉnh thành như Hưng Yên, Hà Nội, TP.HCM... thì lấy đúng địa chỉ thuộc tỉnh thành đó) cùng số điện thoại di động Việt Nam 10 chữ số ngẫu nhiên tự nhiên (chữ số xáo trộn tự nhiên, tuyệt đối không dùng chuỗi số đếm xuôi/ngược hoặc lặp số, không dùng địa chỉ chữ cái chung chung). Sau đó Shop xác nhận lại đơn hàng, địa chỉ và SĐT cho khách.",
};

const REALISTIC_VN_ADDRESSES_BY_HINT: Array<{ keywords: string[]; addresses: string[] }> = [
  {
    keywords: ["hung yen", "hưng yên"],
    addresses: [
      "Số 48 Nguyễn Văn Linh, P. Hiến Nam, TP. Hưng Yên, Hưng Yên",
      "Thôn Nhân Lý, xã Nguyễn Trãi, huyện Ân Thi, tỉnh Hưng Yên",
      "Số 16 đường Chùa Chuông, P. Hiến Nam, TP. Hưng Yên, Hưng Yên",
    ],
  },
  {
    keywords: ["ha noi", "hà nội", "cau giay", "cầu giấy", "me linh", "mê linh"],
    addresses: [
      "Số 24 ngõ 165 Cầu Giấy, P. Dịch Vọng, Q. Cầu Giấy, Hà Nội",
      "Số 108 Trần Duy Hưng, P. Trung Hòa, Q. Cầu Giấy, Hà Nội",
      "Thôn Hạ Lôi, xã Mê Linh, huyện Mê Linh, Hà Nội",
    ],
  },
  {
    keywords: ["hcm", "sài gòn", "sai gon", "tp.hcm"],
    addresses: [
      "Số 112 Nguyễn Đình Chiểu, P. Đa Kao, Quận 1, TP.HCM",
      "Số 74 Phan Xích Long, P. 2, Q. Phú Nhuận, TP.HCM",
    ],
  },
  {
    keywords: ["da nang", "đà nẵng"],
    addresses: [
      "Số 35 Nguyễn Văn Thoại, P. An Hải Đông, Q. Sơn Trà, Đà Nẵng",
    ],
  },
  {
    keywords: ["hai phong", "hải phòng"],
    addresses: [
      "Số 89 Lạch Tray, P. Đổng Quốc Bình, Q. Ngô Quyền, Hải Phòng",
    ],
  },
];

const REALISTIC_VN_ADDRESSES = [
  "Số 48 Nguyễn Văn Linh, P. Hiến Nam, TP. Hưng Yên, Hưng Yên",
  "Số 24 ngõ 165 Cầu Giấy, P. Dịch Vọng, Q. Cầu Giấy, Hà Nội",
  "Số 112 Nguyễn Đình Chiểu, P. Đa Kao, Quận 1, TP.HCM",
  "Số 67 Trần Phú, P. Cái Khế, Q. Ninh Kiều, Cần Thơ",
  "Số 35 Nguyễn Văn Thoại, P. An Hải Đông, Q. Sơn Trà, Đà Nẵng",
  "Số 89 Lạch Tray, P. Đổng Quốc Bình, Q. Ngô Quyền, Hải Phòng",
  "Số 19 Lý Thái Tổ, P. Đại Phúc, TP. Bắc Ninh, Bắc Ninh",
  "Số 214 Cách Mạng Tháng Tám, P. Chánh Nghĩa, TP. Thủ Dầu Một, Bình Dương",
  "Số 53 Trần Hưng Đạo, P. Bà Triệu, TP. Nam Định, Nam Định",
];

function stripDiacriticsLower(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();
}

function buildRealisticVietnamOrderSample(contextText = ""): {
  address: string;
  phone: string;
} {
  const normalizedCtx = stripDiacriticsLower(contextText);
  let pool = REALISTIC_VN_ADDRESSES;
  for (const group of REALISTIC_VN_ADDRESSES_BY_HINT) {
    if (group.keywords.some((kw) => normalizedCtx.includes(stripDiacriticsLower(kw)))) {
      pool = group.addresses;
      break;
    }
  }
  const address = pool[Math.floor(Math.random() * pool.length)];
  const prefixes = ["098", "097", "096", "091", "094", "090", "093", "035", "038", "086"];
  const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
  let tail = "";
  for (let i = 0; i < 7; i++) {
    tail += String(Math.floor(Math.random() * 10));
  }
  if (/^(\d)\1+$/.test(tail) || tail === "7654321" || tail === "1234567" || tail === "3456789") {
    tail = "4829153";
  }
  return { address, phone: `${prefix}${tail}` };
}

function normalizeShopCallName(raw?: string): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";
  const genericSingle = new Set([
    "shop",
    "em",
    "ad",
    "admin",
    "bạn",
    "ban",
    "anh",
    "chị",
    "chi",
    "cô",
    "co",
    "chú",
    "chu",
    "bác",
    "bac",
  ]);
  if (!/\s/.test(trimmed) && !genericSingle.has(trimmed.toLowerCase())) {
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  }
  return trimmed;
}

const RawDialogueItemSchema = z.object({
  sender: z.enum(["customer", "shop"]),
  kind: z.enum(["text", "image", "album"]),
  text: z.string(),
  timestampText: z.string(),
  imageSlots: z.array(
    z.object({
      assetId: z.string().nullable(),
      placeholderText: z.string(),
      caption: z.string(),
    })
  ),
  reactions: z
    .array(
      z.object({
        emoji: z.string(),
        count: z.number().transform((n) => Math.max(1, Math.round(n))),
      })
    )
    .default([]),
});

const DialogueResponseSchema = z.object({
  suggestedCustomerName: z.string().trim().default(""),
  suggestedShopName: z.string().trim().default(""),
  suggestedChatTitle: z.string().trim().default(""),
  startTime: z.string().trim().default(""),
  messages: z.array(RawDialogueItemSchema).min(1),
});

const GENDER_ADDRESSING_MAP: Record<string, string> = {
  auto: "Tự suy luận cách xưng hô phù hợp (Anh/Chị/Bạn) dựa theo tên khách hàng và ngữ cảnh; tránh gọi chung chung 'anh/chị' kiểu máy móc.",
  anh: "Khách là Nam — Shop BẮT BUỘC gọi khách là 'anh' (hoặc 'anh + tên'), khách tự xưng 'anh' hoặc 'mình'. Tuyệt đối không gọi 'chị' hay 'anh/chị'.",
  chi: "Khách là Nữ — Shop BẮT BUỘC gọi khách là 'chị' (hoặc 'chị + tên'), khách tự xưng 'chị' hoặc 'mình'. Tuyệt đối không gọi 'anh' hay 'anh/chị'.",
  ban: "Shop gọi khách là 'bạn' (hoặc 'bạn + tên'), khách tự xưng 'mình'. Tuyệt đối không gọi 'anh/chị'.",
  co: "Khách là Cô lớn tuổi — Shop gọi khách là 'cô' (hoặc 'cô + tên') lễ phép, khách tự xưng 'cô'.",
  chu: "Khách là Chú lớn tuổi — Shop gọi khách là 'chú' (hoặc 'chú + tên') lễ phép, khách tự xưng 'chú'.",
  bac: "Khách lớn tuổi gọi là 'bác' — Shop BẮT BUỘC gọi khách là 'bác' (hoặc 'bác + tên') lễ phép, Shop xưng 'cháu' hoặc 'em' phù hợp, khách tự xưng 'bác' hoặc 'tôi'. Tuyệt đối không gọi 'anh/chị'.",
};

const VisualOcrItemSchema = z.object({
  yPercent: z.number().min(0).max(100),
  alignmentInFrame: z.enum(["left", "right"]),
  bubbleBackground: z.enum(["white", "blue_or_colored", "media"]),
  kind: z.enum(["text", "image", "album"]),
  text: z.string(),
  timestampText: z.string(),
  imageSlots: z.array(
    z.object({
      assetId: z.string().nullable(),
      placeholderText: z.string(),
      caption: z.string(),
    })
  ),
  reactions: z
    .array(
      z.object({
        emoji: z.string(),
        count: z.number().transform((n) => Math.max(1, Math.round(n))),
      })
    )
    .default([]),
});

const VisualOcrResponseSchema = z.object({
  suggestedCustomerName: z.string().trim().default(""),
  suggestedChatTitle: z.string().trim().default(""),
  startTime: z.string().trim().default(""),
  messages: z.array(VisualOcrItemSchema),
});

function parseFrameTimeInfo(raw: string): {
  minutes: number | null;
  dateKey: string | null;
} {
  const timeMatch = /\b(\d{1,2}):(\d{2})\b/.exec(raw);
  const minutes = timeMatch
    ? Math.min(23, Number(timeMatch[1])) * 60 + Math.min(59, Number(timeMatch[2]))
    : null;
  const dateMatch = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(raw);
  const dateKey = dateMatch
    ? `${(dateMatch[3] || "").padStart(4, "20")}-${dateMatch[2].padStart(2, "0")}-${dateMatch[1].padStart(2, "0")}`
    : null;
  return { minutes, dateKey };
}

function mergeFrameMessagesChronologically(
  items: Array<z.infer<typeof VisualOcrItemSchema>>
): Array<z.infer<typeof VisualOcrItemSchema>> {
  if (items.length <= 1) return items;

  const byY = items
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => a.item.yPercent - b.item.yPercent || a.idx - b.idx)
    .map((entry) => entry.item);

  // Fill effective timestamp within contiguous same-side groups so grouped bubbles without a clock stay together
  const effectiveTimes: string[] = byY.map((m) => m.timestampText.trim());
  for (let i = byY.length - 1; i >= 0; i--) {
    if (!effectiveTimes[i] && i + 1 < byY.length && byY[i + 1].alignmentInFrame === byY[i].alignmentInFrame) {
      effectiveTimes[i] = effectiveTimes[i + 1];
    }
  }
  for (let i = 0; i < byY.length; i++) {
    if (!effectiveTimes[i] && i > 0 && byY[i - 1].alignmentInFrame === byY[i].alignmentInFrame) {
      effectiveTimes[i] = effectiveTimes[i - 1];
    }
  }

  type TaggedEntry = {
    item: z.infer<typeof VisualOcrItemSchema>;
    dayIndex: number;
    minutes: number;
    seq: number;
  };

  const buildStream = (side: "left" | "right"): TaggedEntry[] | null => {
    const entries: TaggedEntry[] = [];
    let dayIndex = 0;
    let prevMins: number | null = null;
    let prevDateKey: string | null = null;

    for (let i = 0; i < byY.length; i++) {
      const item = byY[i];
      if (item.alignmentInFrame !== side) continue;
      const { minutes, dateKey } = parseFrameTimeInfo(effectiveTimes[i]);
      if (minutes === null) return null;

      if (dateKey && prevDateKey && dateKey !== prevDateKey) {
        dayIndex++;
      } else if (prevMins !== null && minutes + 60 < prevMins) {
        dayIndex++;
      }
      prevMins = minutes;
      if (dateKey) prevDateKey = dateKey;
      entries.push({ item, dayIndex, minutes, seq: i });
    }
    return entries;
  };

  const leftStream = buildStream("left");
  const rightStream = buildStream("right");
  if (!leftStream || !rightStream || leftStream.length === 0 || rightStream.length === 0) {
    return byY;
  }

  const merged: Array<z.infer<typeof VisualOcrItemSchema>> = [];
  let li = 0;
  let ri = 0;
  while (li < leftStream.length && ri < rightStream.length) {
    const l = leftStream[li];
    const r = rightStream[ri];
    const cmp =
      l.dayIndex !== r.dayIndex
        ? l.dayIndex - r.dayIndex
        : l.minutes !== r.minutes
          ? l.minutes - r.minutes
          : l.seq - r.seq;
    if (cmp <= 0) {
      merged.push(l.item);
      li++;
    } else {
      merged.push(r.item);
      ri++;
    }
  }
  while (li < leftStream.length) merged.push(leftStream[li++].item);
  while (ri < rightStream.length) merged.push(rightStream[ri++].item);
  return merged;
}

async function extractMessagesFromSingleFrameImage(
  client: OpenAI,
  model: string,
  imageUrl: string
): Promise<{
  suggestedCustomerName: string;
  suggestedChatTitle: string;
  startTime: string;
  messages: Array<z.infer<typeof RawDialogueItemSchema>>;
}> {
  const systemPrompt = [
    "Bạn là công cụ OCR bóc tách TỪNG BONG BÓNG TIN NHẮN trong ĐÚNG 1 khung chat dọc (Zalo/Messenger).",
    "QUY TẮC TUYỆT ĐỐI BẮT BUỘC:",
    "1. Đọc ĐẦY ĐỦ từ trên cùng xuống dưới cùng theo đúng thứ tự thời gian (trên trước, dưới sau), KHÔNG được bỏ sót bất kỳ bong bóng, ảnh sản phẩm hay sticker nào.",
    "2. Mỗi bong bóng riêng biệt (kể cả các bong bóng gửi liên tiếp cùng một người, ảnh hoặc sticker) là 1 phần tử riêng trong mảng messages. KHÔNG gộp nhiều bong bóng khác nhau thành một.",
    "3. Chép NGUYÊN VĂN 100% câu chữ, chính tả, dấu câu, viết tắt, teencode, emoji có trong bong bóng đó — TUYỆT ĐỐI KHÔNG tự ý viết lại, KHÔNG sửa từ, KHÔNG bịa thêm câu không có trong ảnh. Không chép tên nhân viên nhỏ dưới bong bóng (như 'huyền') hay chữ nút 'Trả lời' vào nội dung.",
    "4. QUY TẮC TRÁI / PHẢI & THỨ TỰ DỌC BẮT BUỘC (KHÔNG ĐẢO NGƯỢC):",
    "   - yPercent: ước lượng tọa độ dọc từ mép trên khung ảnh (0 là sát mép trên, 100 là sát mép dưới) của từng bong bóng — BẮT BUỘC liệt kê tuần tự từ y nhỏ nhất đến y lớn nhất (không gom hết bên trái trước rồi mới qua bên phải).",
    '   - alignmentInFrame: bong bóng gắn sát lề BÊN TRÁI khung chat (thường có avatar hoặc nằm bên trái) => "left"; bong bóng căn sát lề BÊN PHẢI khung chat (dù màu xanh rất nhạt trên Zalo PC hay kéo rộng qua giữa ảnh) => "right".',
    '   - TUYỆT ĐỐI chỉ nhìn vị trí căn lề TRÁI / PHẢI của bong bóng trong khung chat, KHÔNG đoán vai dựa vào câu chữ hay tên xưng hô bên trong.',
    '   - bubbleBackground: nền trắng/xám sáng => "white"; nền xanh/tím/màu => "blue_or_colored"; ảnh hoặc sticker => "media".',
    "5. Nếu là ảnh sản phẩm hoặc sticker (không phải văn bản), đặt kind='image', assetId=null, ghi mô tả ngắn vào placeholderText (ví dụ: 'Ảnh sản phẩm', 'Sticker mặt cười') và text=''.",
    "6. timestampText CHỈ ghi đúng giờ:phút dạng HH:MM hiển thị dưới bong bóng (ví dụ '08:24', '16:39'); TUYỆT ĐỐI KHÔNG kèm chữ 'Hôm nay', 'Hôm qua', ngày tháng hay định dạng ISO; nếu bong bóng không hiện giờ thì để ''.",
    "7. suggestedChatTitle lấy đúng tiêu đề ở thanh trên cùng của khung (nếu có).",
  ].join("\n");

  const completion = await client.chat.completions.create({
    model,
    temperature: 0,
    messages: [
      { role: "system", content: systemPrompt },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: "Hãy trích xuất đầy đủ và nguyên văn tất cả bong bóng tin nhắn, ảnh và sticker từ trên xuống dưới trong khung chat này.",
          },
          {
            type: "image_url",
            image_url: { url: imageUrl, detail: "high" },
          },
        ],
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "visual_ocr_frame_response",
        strict: true,
        schema: {
          type: "object",
          additionalProperties: false,
          required: [
            "suggestedCustomerName",
            "suggestedChatTitle",
            "startTime",
            "messages",
          ],
          properties: {
            suggestedCustomerName: { type: "string" },
            suggestedChatTitle: { type: "string" },
            startTime: { type: "string" },
            messages: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: [
                  "yPercent",
                  "alignmentInFrame",
                  "bubbleBackground",
                  "kind",
                  "text",
                  "timestampText",
                  "imageSlots",
                  "reactions",
                ],
                properties: {
                  yPercent: { type: "number" },
                  alignmentInFrame: { type: "string", enum: ["left", "right"] },
                  bubbleBackground: {
                    type: "string",
                    enum: ["white", "blue_or_colored", "media"],
                  },
                  kind: { type: "string", enum: ["text", "image", "album"] },
                  text: { type: "string" },
                  timestampText: { type: "string" },
                  imageSlots: {
                    type: "array",
                    items: {
                      type: "object",
                      additionalProperties: false,
                      required: ["assetId", "placeholderText", "caption"],
                      properties: {
                        assetId: { type: ["string", "null"] },
                        placeholderText: { type: "string" },
                        caption: { type: "string" },
                      },
                    },
                  },
                  reactions: {
                    type: "array",
                    items: {
                      type: "object",
                      additionalProperties: false,
                      required: ["emoji", "count"],
                      properties: {
                        emoji: { type: "string" },
                        count: { type: "integer" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  const raw = completion.choices[0]?.message?.content;
  if (!raw) {
    throw new AiServiceError(
      "OpenAI không trả về dữ liệu đọc ảnh.",
      "EMPTY_AI_RESPONSE",
      502
    );
  }
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    throw new AiServiceError(
      "Dữ liệu đọc ảnh từ AI không đúng định dạng JSON.",
      "INVALID_JSON",
      502
    );
  }
  const validated = VisualOcrResponseSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new AiServiceError(
      "Dữ liệu đọc ảnh từ AI không hợp lệ.",
      "INVALID_SCHEMA",
      502
    );
  }

  return {
    suggestedCustomerName: validated.data.suggestedCustomerName,
    suggestedChatTitle: validated.data.suggestedChatTitle,
    startTime: sanitizeShortTimestamp(validated.data.startTime),
    messages: mergeFrameMessagesChronologically(validated.data.messages).map(
      (item) => {
        // Auto rule: left side = customer, right side = shop
        const sender: "customer" | "shop" =
          item.alignmentInFrame === "left" ? "customer" : "shop";
        return {
          sender,
          kind: item.kind,
          text: item.text,
          timestampText: sanitizeShortTimestamp(item.timestampText),
          imageSlots: item.imageSlots,
          reactions: item.reactions,
        };
      }
    ),
  };
}

function sanitizeShortTimestamp(rawTime: string): string {
  const trimmed = rawTime.trim();
  if (!trimmed || /^\d{4}-\d{2}-\d{2}T/i.test(trimmed)) return "";
  const match = /\b(\d{1,2}):(\d{2})\b/.exec(trimmed);
  if (!match) return "";
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

function normalizeMessagesToChat(
  rawMessages: Array<z.infer<typeof RawDialogueItemSchema>>,
  availableIdSet: Set<string>,
  defaultTime: string,
  options?: {
    hideMissingTimestamps?: boolean;
    orderSample?: { address: string; phone: string } | null;
  }
): ChatMessage[] {
  const orderSample = options?.orderSample ?? null;
  const hideMissingTimestamps = options?.hideMissingTimestamps ?? false;
  return rawMessages.map((item) => {
    const cleanSlots =
      item.kind === "text"
        ? []
        : (item.imageSlots.length > 0
            ? item.imageSlots
            : [
                {
                  assetId: null,
                  placeholderText: "Chọn ảnh minh họa",
                  caption: "",
                },
              ]
          ).map((slot) => ({
            id: createId("slot"),
            assetId:
              slot.assetId && availableIdSet.has(slot.assetId)
                ? slot.assetId
                : undefined,
            placeholderText:
              slot.placeholderText.trim() || "Chọn ảnh minh họa",
            caption: slot.caption.trim(),
          }));

    const trimmedText = item.text.trim();
    const text = orderSample
      ? trimmedText
          .replace(/\b0(?:987654321|123456789|912345678|900000000|999999999)\b/g, orderSample.phone)
          .replace(/\b123\s+[Đđ]ường\s+ABC(?:,\s*Phường\s*1,\s*Quận\s*2(?:,\s*TP\.?\s*HCM)?)?/gi, orderSample.address)
      : trimmedText;

    const cleanTime = sanitizeShortTimestamp(item.timestampText);
    const cleanDefaultTime = sanitizeShortTimestamp(defaultTime) || "16:10";

    return {
      id: createId("msg"),
      sender: item.sender,
      kind: item.kind,
      text,
      images: cleanSlots,
      timestampText: cleanTime || cleanDefaultTime,
      showTime: hideMissingTimestamps ? cleanTime.length > 0 : true,
      reactions: (item.reactions ?? []).map((r) => ({
        id: createId("react"),
        emoji: r.emoji.trim() || "❤️",
        count: Math.max(1, r.count),
        visible: true,
      })),
      pageBreakAfter: false,
    };
  });
}

export async function generateDialogueFromOpenAI(params: {
  product: ProductInfo;
  seedingType: string;
  desiredOutline?: string;
  referenceImageDataUrl?: string;
  referenceImageSlices?: string[];
  realismOptions: string[];
  customerName?: string;
  customerGender?: string;
  shopCallName?: string;
  chatTitle?: string;
  startTime?: string;
  idea?: SeedingIdea;
  messageCount: number;
  availableImages: AvailableImageSummary[];
}): Promise<{
  conversationPatch: Partial<ConversationSettings>;
  messages: ChatMessage[];
}> {
  const imageSlices =
    params.referenceImageSlices && params.referenceImageSlices.length > 0
      ? params.referenceImageSlices
      : params.referenceImageDataUrl
        ? [params.referenceImageDataUrl]
        : [];
  const hasReferenceImage = imageSlices.length > 0;
  const hasProductInfo = hasProductRequirements(params.product);
  const extractOnlyFromImage =
    hasReferenceImage && !hasProductInfo && !params.desiredOutline?.trim();
  const { client, model } = getOpenAiClient(hasReferenceImage);
  const availableIdSet = new Set(params.availableImages.map((img) => img.id));

  if (extractOnlyFromImage) {
    const sliceResults = await Promise.all(
      imageSlices.map((sliceUrl) =>
        extractMessagesFromSingleFrameImage(client, model, sliceUrl)
      )
    );
    const combinedRaw = sliceResults.flatMap((r) => r.messages).slice(0, 60);
    if (combinedRaw.length === 0) {
      throw new AiServiceError(
        "Không đọc được bong bóng hội thoại nào trong ảnh mẫu.",
        "EMPTY_AI_RESPONSE",
        502
      );
    }
    const firstChatTitle =
      sliceResults.map((r) => r.suggestedChatTitle.trim()).find(Boolean) || "";
    const firstCustomerName =
      sliceResults.map((r) => r.suggestedCustomerName.trim()).find(Boolean) ||
      firstChatTitle ||
      "Khách hàng";
    const firstTime =
      sliceResults.map((r) => r.startTime.trim()).find(Boolean) ||
      combinedRaw.find((m) => m.timestampText.trim())?.timestampText.trim() ||
      "16:10";

    const normalizedMessages = normalizeMessagesToChat(
      combinedRaw,
      availableIdSet,
      firstTime,
      { hideMissingTimestamps: true }
    );

    const finalChatTitle = firstChatTitle || firstCustomerName;
    return {
      conversationPatch: {
        customerName: firstCustomerName,
        shopName: params.product.brandOrShop.trim() || "Shop",
        chatTitle: finalChatTitle,
        chatTitleOverridden: finalChatTitle !== firstCustomerName,
        startTime: firstTime,
      },
      messages: normalizedMessages,
    };
  }

  const productText = await enrichProductContextWithPublicLinks(params.product);
  const formattedShopCall = normalizeShopCallName(params.shopCallName);
  const hasOrderOption = params.realismOptions.includes(
    "Đặt hàng (khách để lại địa chỉ + SĐT)"
  );
  const orderSample = hasOrderOption
    ? buildRealisticVietnamOrderSample(
        `${params.chatTitle ?? ""} ${params.desiredOutline ?? ""} ${params.product.freeformDescription ?? ""}`
      )
    : null;

  const imagesSection =
    params.availableImages.length > 0
      ? params.availableImages
          .map(
            (img) =>
              `- ID: "${img.id}" | Tên tệp: "${img.name}" | Mô tả: "${img.label || img.name}"`
          )
          .join("\n")
      : "(Chưa có ảnh nào được tải lên. Nếu gợi ý chèn ảnh/album, bắt buộc đặt assetId = null và ghi rõ mô tả vào placeholderText như 'Chọn ảnh bảng điều khiển'.)";

  const realismGuidelines = params.realismOptions
    .map((opt) => `- ${opt}: ${REALISM_INSTRUCTION_MAP[opt] ?? opt}`)
    .join("\n");

  const hasEmojiReactionOption = params.realismOptions.includes("Thả cảm xúc");

  const systemPrompt = [
    "Bạn là người viết kịch bản hội thoại chat bán hàng tiếng Việt tự nhiên (phong cách tin nhắn Zalo giữa Khách và Shop).",
    "QUY TẮC BẮT BUỘC:",
    `1. Trả về ĐÚNG ${params.messageCount} tin nhắn trong mảng messages (không nhiều hơn, không ít hơn).`,
    hasReferenceImage
      ? '1b. ẢNH MẪU THAM KHẢO: Có ảnh seeding mẫu đính kèm (bong bóng bên TRÁI = Khách, bên PHẢI = Shop). Hãy học theo văn phong, nhịp hỏi-đáp, độ dài câu và cấu trúc dẫn dắt của ảnh mẫu, nhưng viết cho đúng sản phẩm và thiết lập bên dưới.'
      : "",
    "2. Viết tiếng Việt tự nhiên theo vai (Khách / Shop) và đúng cách xưng hô được cung cấp. Mỗi tin tập trung vào một ý ngắn gọn, cho phép một người gửi vài tin liên tiếp. Khách có thể hỏi thêm hoặc còn phân vân. Kết thúc phù hợp với dạng seeding đã chọn.",
    formattedShopCall
      ? `2b. QUY TẮC XƯNG HÔ VỚI SHOP (BẮT BUỘC TUÂN THỦ): Khách gọi người bán là "${formattedShopCall}". Mọi câu Khách chào mở đầu hoặc gọi/hỏi Shop đều PHẢI dùng đúng "${formattedShopCall}" (ví dụ: "Chào ${formattedShopCall}...", "${formattedShopCall} ơi...", "...sao hả ${formattedShopCall}?"). TUYỆT ĐỐI KHÔNG tự đổi thành "Chào em", "em ơi" hay "shop ơi" thay cho "${formattedShopCall}".`
      : "",
    "3. TRUNG THỰC DỮ KIỆN: Dùng đúng tên mẫu mã, số liệu và chính sách có trong thông tin sản phẩm. Nếu thiếu giá, thời hạn bảo hành hoặc thông số chi tiết, cho Shop hỏi lại hoặc hẹn kiểm tra/báo lại — TUYỆT ĐỐI KHÔNG tự đặt con số, không bịa trải nghiệm đã mua hay lời chứng thực giả.",
    "4. Với sản phẩm sức khỏe, chỉ bám vào tính năng đã nhập, tuyệt đối không hứa hẹn chữa khỏi hoặc dựng kết quả điều trị.",
    "5. CHÈN ẢNH: Khi phù hợp ngữ cảnh (hoặc khi dạng seeding yêu cầu cho xem ảnh/video thật), có thể dùng kind='image' (1 slot) hoặc kind='album' (2-3 slots). CHỈ được dùng assetId nằm trong danh sách ảnh khả dụng; nếu không có ảnh phù hợp, đặt assetId=null và ghi gợi ý cụ thể vào placeholderText (ví dụ: 'Chọn ảnh bảng điều khiển'). Nếu kind='text', để imageSlots là mảng rỗng [].",
    "6. Thời gian timestampText định dạng HH:MM (ví dụ '16:10', '16:12') tăng hợp lý theo thứ tự hội thoại.",
    hasEmojiReactionOption
      ? "7. Vì người dùng chọn 'Thả cảm xúc', hãy thêm reactions (ví dụ [{emoji: '❤️', count: 1}]) cho 1-2 tin phù hợp; các tin khác để reactions: []."
      : "7. Để reactions là mảng rỗng [] trừ khi cần thiết.",
  ]
    .filter(Boolean)
    .join("\n");

  const userPrompt = [
    "=== THÔNG TIN SẢN PHẨM ===",
    productText,
    "",
    "=== DẠNG SEEDING MONG MUỐN ===",
    params.seedingType,
    params.desiredOutline?.trim()
      ? `\n=== DÀN Ý MONG MUỐN & DỮ LIỆU BỔ SUNG (BẮT BUỘC BÁM SÁT) ===\n${params.desiredOutline.trim()}`
      : "",
    params.idea?.context?.trim()
      ? `Ghi chú bổ sung: ${params.idea.context.trim()}`
      : "",
    "",
    realismGuidelines
      ? `=== TÙY CHỌN TĂNG SỰ CHÂN THẬT (ÁP DỤNG NGHIÊM TÚC) ===\n${realismGuidelines}`
      : "",
    params.customerName && params.customerName !== "Khách hàng"
      ? `Tên khách hàng cần xưng hô trong hội thoại: ${params.customerName}`
      : "",
    params.chatTitle?.trim()
      ? `Tiêu đề / bối cảnh hội thoại (có thể chứa tên hoặc tỉnh/thành của khách): ${params.chatTitle.trim()}`
      : "",
    params.customerGender
      ? `Giới tính / cách gọi khách hàng: ${GENDER_ADDRESSING_MAP[params.customerGender] ?? GENDER_ADDRESSING_MAP.auto}`
      : "",
    formattedShopCall
      ? `Tên gọi Shop BẮT BUỘC Khách dùng khi gọi Shop/nhân viên: "${formattedShopCall}" (ngay câu chào đầu tiên phải chào "${formattedShopCall}", KHÔNG chào "em" trừ khi Tên gọi Shop là "em").`
      : "",
    orderSample
      ? `Dữ liệu đặt hàng mẫu CHÂN THẬT để Khách dùng khi chốt đơn (dùng đúng số điện thoại và địa chỉ thật này hoặc địa chỉ thật cùng khu vực): Địa chỉ "${orderSample.address}", SĐT "${orderSample.phone}".`
      : "",
    params.startTime ? `Giờ bắt đầu hội thoại: ${params.startTime}` : "",
    "",
    `=== SỐ TIN NHẮN YÊU CẦU: ${params.messageCount} ===`,
    "",
    "=== DANH SÁCH ẢNH NGƯỜI DÙNG ĐÃ TẢI ===",
    imagesSection,
  ]
    .filter(Boolean)
    .join("\n");

  const userMessageContent: OpenAI.Chat.Completions.ChatCompletionUserMessageParam["content"] =
    imageSlices.length > 0
      ? [
          { type: "text", text: userPrompt },
          ...imageSlices.map((sliceUrl) => ({
            type: "image_url" as const,
            image_url: {
              url: sliceUrl,
              detail: "high" as const,
            },
          })),
        ]
      : userPrompt;

  const completion = await client.chat.completions.create({
    model,
    temperature: 0.75,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessageContent },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "seeding_dialogue_response",
        strict: true,
        schema: {
          type: "object",
          additionalProperties: false,
          required: [
            "suggestedCustomerName",
            "suggestedShopName",
            "suggestedChatTitle",
            "startTime",
            "messages",
          ],
          properties: {
            suggestedCustomerName: { type: "string" },
            suggestedShopName: { type: "string" },
            suggestedChatTitle: { type: "string" },
            startTime: { type: "string" },
            messages: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: [
                  "sender",
                  "kind",
                  "text",
                  "timestampText",
                  "imageSlots",
                  "reactions",
                ],
                properties: {
                  sender: { type: "string", enum: ["customer", "shop"] },
                  kind: { type: "string", enum: ["text", "image", "album"] },
                  text: { type: "string" },
                  timestampText: { type: "string" },
                  imageSlots: {
                    type: "array",
                    items: {
                      type: "object",
                      additionalProperties: false,
                      required: ["assetId", "placeholderText", "caption"],
                      properties: {
                        assetId: { type: ["string", "null"] },
                        placeholderText: { type: "string" },
                        caption: { type: "string" },
                      },
                    },
                  },
                  reactions: {
                    type: "array",
                    items: {
                      type: "object",
                      additionalProperties: false,
                      required: ["emoji", "count"],
                      properties: {
                        emoji: { type: "string" },
                        count: { type: "integer" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  const raw = completion.choices[0]?.message?.content;
  if (!raw) {
    throw new AiServiceError("OpenAI không trả về dữ liệu hội thoại.", "EMPTY_AI_RESPONSE", 502);
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    throw new AiServiceError("Dữ liệu hội thoại từ AI không đúng định dạng JSON.", "INVALID_JSON", 502);
  }

  const validated = DialogueResponseSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new AiServiceError(
      "Dữ liệu hội thoại từ AI không hợp lệ hoặc thiếu trường bắt buộc.",
      "INVALID_SCHEMA",
      502
    );
  }

  const data = validated.data;
  if (data.messages.length === 0) {
    throw new AiServiceError(
      "AI không tạo được tin nhắn nào. Vui lòng bấm thử lại.",
      "EMPTY_AI_RESPONSE",
      502
    );
  }
  if (
    data.messages.length < params.messageCount &&
    params.messageCount - data.messages.length > 4
  ) {
    throw new AiServiceError(
      `AI trả về ${data.messages.length} tin nhắn, ít hơn nhiều so với ${params.messageCount} tin đã yêu cầu. Vui lòng bấm thử lại.`,
      "MESSAGE_COUNT_MISMATCH",
      502
    );
  }

  let rawMessages = data.messages.slice(0, params.messageCount);
  while (rawMessages.length < params.messageCount) {
    const prev = rawMessages[rawMessages.length - 1];
    const nextSender: "customer" | "shop" =
      prev?.sender === "customer" ? "shop" : "customer";
    const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(prev?.timestampText?.trim() || data.startTime);
    const totalMins = timeMatch
      ? ((Number(timeMatch[1]) * 60 + Number(timeMatch[2]) + 1) % (24 * 60))
      : 16 * 60 + 10 + rawMessages.length;
    const nextTime = `${String(Math.floor(totalMins / 60)).padStart(2, "0")}:${String(totalMins % 60).padStart(2, "0")}`;
    rawMessages = [
      ...rawMessages,
      {
        sender: nextSender,
        kind: "text",
        text:
          nextSender === "shop"
            ? "Dạ vâng, cần hỗ trợ thêm cứ nhắn shop em nhé!"
            : "Ok shop nhé!",
        timestampText: nextTime,
        imageSlots: [],
        reactions: [],
      },
    ];
  }

  const normalizedMessages = normalizeMessagesToChat(
    rawMessages,
    availableIdSet,
    data.startTime,
    { orderSample }
  );

  const suggestedCustomerName = data.suggestedCustomerName.trim() || "Khách hàng";
  const suggestedChatTitle = data.suggestedChatTitle.trim() || suggestedCustomerName;

  return {
    conversationPatch: {
      customerName: suggestedCustomerName,
      shopName:
        data.suggestedShopName.trim() ||
        params.product.brandOrShop.trim() ||
        "Shop",
      chatTitle: suggestedChatTitle,
      chatTitleOverridden: suggestedChatTitle !== suggestedCustomerName,
      startTime: data.startTime.trim() || "16:10",
    },
    messages: normalizedMessages,
  };
}

const RewriteResponseSchema = z.object({
  text: z.string().trim().min(1),
});

export async function rewriteSingleMessageWithOpenAI(params: {
  product: ProductInfo;
  customerGender?: string;
  shopCallName?: string;
  messages: Array<{ id: string; sender: "customer" | "shop"; kind: string; text: string }>;
  targetMessageId: string;
  instruction?: string;
}): Promise<string> {
  const targetIndex = params.messages.findIndex((m) => m.id === params.targetMessageId);
  if (targetIndex === -1) {
    throw new AiServiceError("Không tìm thấy tin nhắn cần viết lại.", "NOT_FOUND", 404);
  }

  const target = params.messages[targetIndex];
  const { client, model } = getOpenAiClient();
  const productText = buildProductContextText(params.product);

  const transcriptContext = params.messages
    .map((m, idx) => {
      const roleLabel = m.sender === "customer" ? "Khách" : "Shop";
      const marker = idx === targetIndex ? ">>> [CẦN VIẾT LẠI] " : "";
      return `${marker}#${idx + 1} (${roleLabel} - ${m.kind}): ${m.text || "[Tin ảnh]"}`;
    })
    .join("\n");

  const completion = await client.chat.completions.create({
    model,
    temperature: 0.75,
    messages: [
      {
        role: "system",
        content: [
          "Bạn đang chỉnh sửa DUY NHẤT một tin nhắn trong hội thoại seeding tiếng Việt.",
          "Hãy viết một phương án thay thế tự nhiên, khớp mạch với các tin trước và sau, đúng vai người gửi, đúng cách xưng hô.",
          normalizeShopCallName(params.shopCallName)
            ? `Nếu là tin của Khách và có gọi người bán, BẮT BUỘC gọi đúng "${normalizeShopCallName(params.shopCallName)}" (không tự đổi thành "em" hay "shop").`
            : "",
          "Tuyệt đối tuân thủ dữ kiện sản phẩm, không tự bịa giá, bảo hành hay thông số chưa được cung cấp.",
          "Chỉ trả về nội dung câu thay thế cho đúng tin được đánh dấu.",
        ]
          .filter(Boolean)
          .join("\n"),
      },
      {
        role: "user",
        content: [
          "=== SẢN PHẨM ===",
          productText,
          "",
          "=== MẠCH HỘI THOẠI ===",
          transcriptContext,
          "",
          `Tin cần viết lại (#${targetIndex + 1}, vai: ${target.sender === "customer" ? "Khách" : "Shop"}): "${target.text}"`,
          params.customerGender
            ? `Giới tính / cách gọi khách: ${GENDER_ADDRESSING_MAP[params.customerGender] ?? GENDER_ADDRESSING_MAP.auto}`
            : "",
          params.shopCallName?.trim()
            ? `Cách khách hàng gọi Shop ("Tên gọi Shop"): "${params.shopCallName.trim()}"`
            : "",
          params.instruction?.trim()
            ? `Ghi chú chỉnh sửa thêm: ${params.instruction.trim()}`
            : "",
        ]
          .filter(Boolean)
          .join("\n"),
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "rewrite_message_response",
        strict: true,
        schema: {
          type: "object",
          additionalProperties: false,
          required: ["text"],
          properties: {
            text: { type: "string" },
          },
        },
      },
    },
  });

  const raw = completion.choices[0]?.message?.content;
  if (!raw) {
    throw new AiServiceError("OpenAI không trả về câu viết lại.", "EMPTY_AI_RESPONSE", 502);
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    throw new AiServiceError("Phản hồi viết lại không đúng định dạng JSON.", "INVALID_JSON", 502);
  }

  const validated = RewriteResponseSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new AiServiceError("Phản hồi viết lại từ AI không hợp lệ.", "INVALID_SCHEMA", 502);
  }

  return validated.data.text;
}
