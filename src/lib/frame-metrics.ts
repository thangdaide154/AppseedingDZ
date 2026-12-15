import type { ExportMode } from "@/types/seeding";

export interface FrameMetrics {
  mode: ExportMode;
  fontScale: number;
  pageWidth: number;
  pageHeight: number;
  frameWidth: number;
  frameHeight: number;
  dividerWidth: number;
  headerHeight: number;
  headerPaddingX: number;
  headerGap: number;
  headerActionsGap: number;
  headerTitleFontSize: number;
  composerHeight: number;
  composerFontSize: number;
  iconSize: number;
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
  const fontScale = baseFontSize / 22;
  const headerHeight = Math.round(128 * fontScale);
  const composerHeight = Math.round(114 * fontScale);
  const bodyHeight = 1920 - headerHeight - composerHeight;
  const bodyPaddingTop = Math.round(28 * fontScale);
  const bodyPaddingBottom = Math.round(28 * fontScale);

  const isDouble = mode === "double";
  const dividerWidth = isDouble ? 4 : 0;
  const pageWidth = isDouble ? 2160 : 1080;
  const frameWidth = isDouble ? 1078 : 1080;

  return {
    mode,
    fontScale,
    pageWidth,
    pageHeight: 1920,
    frameWidth,
    frameHeight: 1920,
    dividerWidth,
    headerHeight,
    headerPaddingX: Math.round(26 * fontScale),
    headerGap: Math.round(18 * fontScale),
    headerActionsGap: Math.round(24 * fontScale),
    headerTitleFontSize: Math.round(34 * fontScale),
    composerHeight,
    composerFontSize: Math.round(29 * fontScale),
    iconSize: Math.round(39 * fontScale),
    bodyHeight,
    bodyPaddingX: Math.round(28 * fontScale),
    bodyPaddingTop,
    bodyPaddingBottom,
    availableContentHeight: bodyHeight - bodyPaddingTop - bodyPaddingBottom,
    avatarSize: Math.round(70 * fontScale),
    avatarGap: Math.round(16 * fontScale),
    effectiveFontSize: Math.round(baseFontSize * 1.38),
    lineHeight: 1.4,
    bubbleMaxWidthPercent: 74,
    bubblePaddingX: Math.round(24 * fontScale),
    bubblePaddingY: Math.round(16 * fontScale),
    sameSenderGap: Math.round(10 * fontScale),
    turnGap: Math.round(22 * fontScale),
    reactionHeightReserve: Math.round(26 * fontScale),
  };
}
