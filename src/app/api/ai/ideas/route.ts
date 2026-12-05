import { NextResponse } from "next/server";
import { z } from "zod";

export const maxDuration = 60;
import {
  AiServiceError,
  generateIdeasFromOpenAI,
  ProductInfoSchema,
} from "@/lib/openai-server";
import { hasProductRequirements } from "@/lib/defaults";

const RequestSchema = z.object({
  product: ProductInfoSchema,
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Dữ liệu sản phẩm không hợp lệ.",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    if (!hasProductRequirements(parsed.data.product)) {
      return NextResponse.json(
        {
          error:
            "Vui lòng nhập tên sản phẩm và ít nhất một dữ kiện hoặc đoạn mô tả.",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const ideas = await generateIdeasFromOpenAI(parsed.data.product);
    return NextResponse.json({ ideas });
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
        : "Không thể kết nối OpenAI lúc này. Vui lòng thử lại.";
    return NextResponse.json(
      { error: `Lỗi tạo ý tưởng: ${message}`, code: "AI_REQUEST_FAILED" },
      { status: 500 }
    );
  }
}
