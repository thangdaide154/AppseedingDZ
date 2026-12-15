import { NextResponse } from "next/server";
import { z } from "zod";

export const maxDuration = 60;
import {
  formatAiRouteError,
  AvailableImageSummarySchema,
  generateDialogueFromOpenAI,
  ProductInfoSchema,
  SeedingIdeaInputSchema,
} from "@/lib/openai-server";

const ImageDataUrlSchema = z
  .string()
  .max(6_000_000, "Ảnh seeding mẫu quá lớn.")
  .refine(
    (val) =>
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(
        val
      ),
    "Ảnh seeding mẫu không đúng định dạng ảnh hợp lệ."
  );

const RequestSchema = z.object({
  product: ProductInfoSchema,
  seedingType: z.string().trim().min(1, "Vui lòng chọn dạng seeding."),
  desiredOutline: z.string().optional(),
  referenceImageDataUrl: ImageDataUrlSchema.optional(),
  referenceImageSlices: z.array(ImageDataUrlSchema).max(2).optional(),
  realismOptions: z.array(z.string()).default([]),
  customerName: z.string().optional(),
  customerGender: z.string().optional(),
  shopCallName: z.string().optional(),
  chatTitle: z.string().optional(),
  startTime: z.string().optional(),
  idea: SeedingIdeaInputSchema.optional(),
  messageCount: z.number().int().min(2).max(30),
  availableImages: z.array(AvailableImageSummarySchema).default([]),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ??
            "Dữ liệu đầu vào tạo hội thoại không hợp lệ.",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const result = await generateDialogueFromOpenAI(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    const formatted = formatAiRouteError(err, "Lỗi tạo hội thoại");
    return NextResponse.json(formatted.body, { status: formatted.status });
  }
}
