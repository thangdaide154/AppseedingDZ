import { NextResponse } from "next/server";
import { z } from "zod";

export const maxDuration = 60;
import {
  AiServiceError,
  AvailableImageSummarySchema,
  generateDialogueFromOpenAI,
  ProductInfoSchema,
  SeedingIdeaInputSchema,
} from "@/lib/openai-server";

const RequestSchema = z.object({
  product: ProductInfoSchema,
  seedingType: z.string().trim().min(1, "Vui lòng chọn dạng seeding."),
  realismOptions: z.array(z.string()).default([]),
  customerName: z.string().optional(),
  customerGender: z.string().optional(),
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
    if (err instanceof AiServiceError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    const message =
      err instanceof Error
        ? err.message
        : "Không thể tạo hội thoại từ OpenAI. Vui lòng thử lại.";
    return NextResponse.json(
      { error: `Lỗi tạo hội thoại: ${message}`, code: "AI_REQUEST_FAILED" },
      { status: 500 }
    );
  }
}
