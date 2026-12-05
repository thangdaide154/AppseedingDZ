import { NextResponse } from "next/server";
import { z } from "zod";

export const maxDuration = 60;
import {
  AiServiceError,
  ProductInfoSchema,
  rewriteSingleMessageWithOpenAI,
} from "@/lib/openai-server";

const RequestSchema = z.object({
  product: ProductInfoSchema,
  customerGender: z.string().optional(),
  targetMessageId: z.string().min(1),
  instruction: z.string().optional(),
  messages: z
    .array(
      z.object({
        id: z.string().min(1),
        sender: z.enum(["customer", "shop"]),
        kind: z.enum(["text", "image", "album"]),
        text: z.string(),
      })
    )
    .min(1),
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
            "Dữ liệu viết lại tin nhắn không hợp lệ.",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const text = await rewriteSingleMessageWithOpenAI(parsed.data);
    return NextResponse.json({ text });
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
        : "Không thể viết lại tin nhắn lúc này. Vui lòng thử lại.";
    return NextResponse.json(
      { error: `Lỗi viết lại tin: ${message}`, code: "AI_REQUEST_FAILED" },
      { status: 500 }
    );
  }
}
