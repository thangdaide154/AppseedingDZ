import type { ExportMode } from "@/types/seeding";

export interface FrameMetrics {
  mode: ExportMode;
  pageWidth: number;
  pageHeight: number;
  frameWidth: number;
  frameHeight: number;
  dividerWidth: number;
  headerHeight: number;
  composerHeight: number;
  bodyHeight: number;
  bodyPaddingX: number;
  bodyPaddingTop: number;
  bodyPaddingBottom: number;
  availableContentHeight: number;
  avatarSize: number;
  avatarGap: number;
  effectiveFontSize: number;
  lineHeight: number;
  bubbleMaxWidthPercent: number;
  bubblePaddingX: number;
  bubblePaddingY: number;
  sameSenderGap: number;
  turnGap: number;
  reactionHeightReserve: number;
}

export function getFrameMetrics(
  mode: ExportMode,
  baseFontSize: number
): FrameMetrics {
  const headerHeight = 128;
  const composerHeight = 114;
  const bodyHeight = 1920 - headerHeight - composerHeight;
  const bodyPaddingTop = 28;
  const bodyPaddingBottom = 28;

  const isDouble = mode === "double";
  const dividerWidth = isDouble ? 4 : 0;
  const pageWidth = isDouble ? 2160 : 1080;
  const frameWidth = isDouble ? 1078 : 1080;

  return {
    mode,
    pageWidth,
    pageHeight: 1920,
    frameWidth,
    frameHeight: 1920,
    dividerWidth,
    headerHeight,
    composerHeight,
    bodyHeight,
    bodyPaddingX: 28,
    bodyPaddingTop,
    bodyPaddingBottom,
    availableContentHeight: bodyHeight - bodyPaddingTop - bodyPaddingBottom,
    avatarSize: 70,
    avatarGap: 16,
    effectiveFontSize: Math.round(baseFontSize * 1.38),
    lineHeight: 1.4,
    bubbleMaxWidthPercent: 74,
    bubblePaddingX: 24,
    bubblePaddingY: 16,
    sameSenderGap: 10,
    turnGap: 22,
    reactionHeightReserve: 26,
  };
}
