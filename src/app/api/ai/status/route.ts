import { NextResponse } from "next/server";
import { getOpenAiConfig } from "@/lib/openai-server";

export async function GET() {
  return NextResponse.json(getOpenAiConfig());
}
