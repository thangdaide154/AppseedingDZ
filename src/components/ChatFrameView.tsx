"use client";

import React from "react";
import type {
  ConversationSettings,
  DisplayChunk,
  ExportPageLayout,
  FrameLayout,
  MediaAsset,
  PresentationSettings,
} from "@/types/seeding";
import { getFrameMetrics, type FrameMetrics } from "@/lib/frame-metrics";
import { getImageSlotSize, getVisibleReactions } from "@/lib/pagination";
import { buildFontFamilyCss, getInitials } from "@/lib/defaults";

function getContrastTextColor(hexColor: string): string {
  const hex = hexColor.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return "#0F172A";
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.52 ? "#FFFFFF" : "#0F172A";
}

function getSubtleTextColor(hexColor: string): string {
  return getContrastTextColor(hexColor) === "#FFFFFF"
    ? "rgba(255,255,255,0.78)"
    : "#64748B";
}

interface SingleFrameProps {
  frame: FrameLayout;
  metrics: FrameMetrics;
  conversation: ConversationSettings;
  presentation: PresentationSettings;
  assetsMap: Map<string, MediaAsset>;
}

function AvatarBadge({
  asset,
  name,
  size,
  accentColor,
}: {
  asset?: MediaAsset;
  name: string;
  size: number;
  accentColor: string;
}) {
  if (asset?.dataUrl) {
    return (
      <img
        src={asset.dataUrl}
        alt={name}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: "9999px",
          objectFit: "cover",
          display: "block",
          border: "1px solid rgba(15, 23, 42, 0.08)",
        }}
      />
    );
  }

  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: "9999px",
        background: `linear-gradient(135deg, ${accentColor} 0%, #64748B 100%)`,
        color: "#FFFFFF",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontWeight: 700,
        fontSize: `${Math.round(size * 0.36)}px`,
        letterSpacing: "0.02em",
        boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.28)",
      }}
    >
      {getInitials(name)}
    </div>
  );
}

function ChatChunkRow({
  chunk,
  prevChunk,
  metrics,
  conversation,
  presentation,
  assetsMap,
}: {
  chunk: DisplayChunk;
  prevChunk: DisplayChunk | null;
  metrics: FrameMetrics;
  conversation: ConversationSettings;
  presentation: PresentationSettings;
  assetsMap: Map<string, MediaAsset>;
}) {
  const topGap = !prevChunk
    ? 0
    : prevChunk.sender === chunk.sender
      ? metrics.sameSenderGap
      : metrics.turnGap;

  const isShop = chunk.sender === "shop";
  const bubbleColor = isShop
    ? presentation.shopBubbleColor
    : presentation.customerBubbleColor;
  const textColor = getContrastTextColor(bubbleColor);
  const subTextColor = getSubtleTextColor(bubbleColor);

  const customerAvatar = conversation.customerAvatarId
    ? assetsMap.get(conversation.customerAvatarId)
    : undefined;

  const maxBubbleW = Math.floor(
    (metrics.frameWidth -
      metrics.bodyPaddingX * 2 -
      (presentation.showAvatar ? metrics.avatarSize + metrics.avatarGap : 0)) *
      (metrics.bubbleMaxWidthPercent / 100)
  );

  const visibleReactions = getVisibleReactions(chunk.reactions);
  const reactionFontSize = Math.max(
    11,
    Math.round(metrics.effectiveFontSize * 0.64)
  );
  const timeFontSize = Math.max(
    11,
    Math.round(metrics.effectiveFontSize * 0.66)
  );
  const metaNoteFontSize = Math.max(
    11,
    Math.round(metrics.effectiveFontSize * 0.72)
  );

  return (
    <div
      style={{
        paddingTop: `${topGap}px`,
        display: "flex",
        alignItems: "flex-start",
        justifyContent: isShop ? "flex-end" : "flex-start",
        width: "100%",
        boxSizing: "border-box",
      }}
    >
      {!isShop && presentation.showAvatar && (
        <div
          style={{
            width: `${metrics.avatarSize}px`,
            height: `${metrics.avatarSize}px`,
            marginRight: `${metrics.avatarGap}px`,
            flexShrink: 0,
          }}
        >
          {chunk.isFirstInGroup ? (
            <AvatarBadge
              asset={customerAvatar}
              name={conversation.customerName || "Khách"}
              size={metrics.avatarSize}
              accentColor={presentation.headerColor}
            />
          ) : null}
        </div>
      )}

      <div
        style={{
          maxWidth: `${maxBubbleW}px`,
          display: "flex",
          flexDirection: "column",
          alignItems: isShop ? "flex-end" : "flex-start",
          position: "relative",
        }}
      >
        {chunk.kind === "text" ? (
          <div
            style={{
              backgroundColor: bubbleColor,
              color: textColor,
              padding: `${metrics.bubblePaddingY}px ${metrics.bubblePaddingX}px`,
              borderRadius: `${metrics.bubbleRadius}px`,
              fontSize: `${metrics.effectiveFontSize}px`,
              lineHeight: metrics.lineHeight,
              boxShadow: "0 1px 2px rgba(15, 23, 42, 0.05)",
              border: "1px solid rgba(15, 23, 42, 0.06)",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              overflowWrap: "anywhere",
              boxSizing: "border-box",
            }}
          >
            {chunk.isContinuation && (
              <div
                style={{
                  fontSize: `${metaNoteFontSize}px`,
                  color: subTextColor,
                  fontStyle: "italic",
                  marginBottom: "4px",
                }}
              >
                (tiếp theo)
              </div>
            )}
            <div>{chunk.text || " "}</div>
            {chunk.hasMoreAfter && (
              <div
                style={{
                  fontSize: `${metaNoteFontSize}px`,
                  color: subTextColor,
                  fontStyle: "italic",
                  marginTop: "4px",
                }}
              >
                … (xem tiếp khung sau)
              </div>
            )}
            {presentation.showTimestamp &&
              chunk.showTime &&
              chunk.timestampText && (
                <div
                  style={{
                    fontSize: `${timeFontSize}px`,
                    color: subTextColor,
                    marginTop: "8px",
                    lineHeight: 1.15,
                  }}
                >
                  {chunk.timestampText}
                </div>
              )}
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: isShop ? "flex-end" : "flex-start",
            }}
          >
            {chunk.text.trim().length > 0 && (
              <div
                style={{
                  backgroundColor: bubbleColor,
                  color: textColor,
                  padding: `${metrics.bubblePaddingY}px ${metrics.bubblePaddingX}px`,
                  borderRadius: "20px",
                  fontSize: `${metrics.effectiveFontSize}px`,
                  lineHeight: metrics.lineHeight,
                  marginBottom: "8px",
                  boxShadow: "0 1px 2px rgba(15, 23, 42, 0.08)",
                  border: "1px solid rgba(15, 23, 42, 0.06)",
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word",
                }}
              >
                {chunk.text}
              </div>
            )}

            {(() => {
              const layout = getImageSlotSize(
                chunk.kind,
                chunk.images,
                metrics,
                assetsMap
              );
              const gap = 8;

              if (chunk.kind === "image") {
                const slot = chunk.images[0];
                const asset = slot?.assetId
                  ? assetsMap.get(slot.assetId)
                  : undefined;
                const boxW = layout.singleSize?.width ?? layout.containerWidth;
                const boxH = layout.singleSize?.height ?? 340;

                return (
                  <div
                    style={{
                      width: `${boxW}px`,
                      height: `${boxH}px`,
                      borderRadius: "18px",
                      overflow: "hidden",
                      backgroundColor: "#CBD5E1",
                      boxShadow: "0 2px 6px rgba(15, 23, 42, 0.10)",
                      border: "1px solid rgba(15, 23, 42, 0.08)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {asset?.dataUrl ? (
                      <img
                        src={asset.dataUrl}
                        alt={slot?.caption || asset.label || asset.name}
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          display: "block",
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: "100%",
                          height: "100%",
                          border: "2px dashed #64748B",
                          backgroundColor: "#F1F5F9",
                          color: "#475569",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          padding: "12px",
                          textAlign: "center",
                          fontSize: `${metaNoteFontSize}px`,
                          boxSizing: "border-box",
                        }}
                      >
                        <span style={{ fontWeight: 600 }}>Ô chờ ảnh</span>
                        <span style={{ marginTop: "4px" }}>
                          {slot?.placeholderText || "Chưa chọn tệp ảnh"}
                        </span>
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <div
                  style={{
                    width: `${layout.containerWidth}px`,
                    display: "grid",
                    gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
                    gap: `${gap}px`,
                    borderRadius: "18px",
                    overflow: "hidden",
                    boxShadow: "0 2px 6px rgba(15, 23, 42, 0.10)",
                  }}
                >
                  {chunk.images.map((slot) => {
                    const asset = slot.assetId
                      ? assetsMap.get(slot.assetId)
                      : undefined;
                    return (
                      <div
                        key={slot.id}
                        style={{
                          height: `${layout.tileHeight ?? 140}px`,
                          backgroundColor: "#CBD5E1",
                          overflow: "hidden",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {asset?.dataUrl ? (
                          <img
                            src={asset.dataUrl}
                            alt={slot.caption || asset.label || asset.name}
                            style={{
                              width: "100%",
                              height: "100%",
                              objectFit: "cover",
                              display: "block",
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              width: "100%",
                              height: "100%",
                              border: "2px dashed #64748B",
                              backgroundColor: "#F1F5F9",
                              color: "#475569",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              padding: "6px",
                              textAlign: "center",
                              fontSize: `${Math.max(10, metaNoteFontSize - 2)}px`,
                              boxSizing: "border-box",
                            }}
                          >
                            {slot.placeholderText || "Chưa chọn ảnh"}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            {presentation.showTimestamp &&
              chunk.showTime &&
              chunk.timestampText && (
                <div
                  style={{
                    marginTop: "8px",
                    backgroundColor: "rgba(71, 85, 105, 0.55)",
                    color: "#FFFFFF",
                    borderRadius: "9999px",
                    padding: "3px 12px",
                    fontSize: `${timeFontSize}px`,
                    lineHeight: 1.2,
                    alignSelf: "flex-start",
                  }}
                >
                  {chunk.timestampText}
                </div>
              )}
          </div>
        )}

        {visibleReactions.length > 0 && (
          <div
            style={{
              marginTop: "-10px",
              alignSelf: "flex-end",
              display: "flex",
              alignItems: "center",
              gap: "6px",
              zIndex: 2,
            }}
          >
            {visibleReactions.map((reaction) => (
              <div
                key={reaction.id}
                style={{
                  backgroundColor: "#FFFFFF",
                  color: "#334155",
                  borderRadius: "9999px",
                  padding: "3px 10px",
                  fontSize: `${reactionFontSize}px`,
                  fontWeight: 600,
                  lineHeight: 1.2,
                  boxShadow: "0 1px 4px rgba(15, 23, 42, 0.16)",
                  border: "1px solid rgba(15, 23, 42, 0.06)",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "3px",
                }}
              >
                <span>{reaction.emoji}</span>
                <span>{reaction.count}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ChatSingleFrame({
  frame,
  metrics,
  conversation,
  presentation,
  assetsMap,
}: SingleFrameProps) {
  const headerTextColor = getContrastTextColor(presentation.headerColor);
  const titleText =
    (conversation.chatTitleOverridden
      ? conversation.chatTitle
      : conversation.customerName) ||
    conversation.customerName ||
    "Khách hàng";

  const iconSize = metrics.iconSize;
  const headerFontFamily = buildFontFamilyCss(presentation.fontFamily);

  return (
    <div
      style={{
        width: `${metrics.frameWidth}px`,
        height: `${metrics.frameHeight}px`,
        display: "flex",
        flexDirection: "column",
        backgroundColor: presentation.chatBgColor,
        overflow: "hidden",
        position: "relative",
        fontFamily: headerFontFamily,
        boxSizing: "border-box",
      }}
    >
      {/* Top Chat Header */}
      <div
        style={{
          height: `${metrics.headerHeight}px`,
          background: `linear-gradient(90deg, ${presentation.headerColor} 0%, ${presentation.headerColor}E8 100%)`,
          color: headerTextColor,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: `0 ${metrics.headerPaddingX}px`,
          flexShrink: 0,
          boxShadow: "0 2px 6px rgba(15, 23, 42, 0.12)",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: `${metrics.headerGap}px`,
            minWidth: 0,
            flex: 1,
          }}
        >
          {/* Zalo Back Arrow Icon */}
          <svg
            width={iconSize}
            height={iconSize}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ flexShrink: 0 }}
          >
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
          <div
            style={{
              fontSize: `${metrics.headerTitleFontSize}px`,
              fontWeight: 600,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {titleText}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: `${metrics.headerActionsGap}px`,
            flexShrink: 0,
            marginLeft: "12px",
          }}
        >
          {/* Custom Phone Call Icon */}
          <svg
            width={iconSize}
            height={iconSize}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92z" />
          </svg>
          {/* Custom Video Icon */}
          <svg
            width={iconSize}
            height={iconSize}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="2" y="6" width="14" height="12" rx="2.5" />
            <path d="M16 10l6-3v10l-6-3z" />
          </svg>
          {/* Zalo Bullet-List Menu Icon */}
          <svg
            width={iconSize}
            height={iconSize}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.95"
            strokeLinecap="round"
          >
            <circle cx="5" cy="7" r="1.2" fill="currentColor" stroke="none" />
            <line x1="9.5" y1="7" x2="20" y2="7" />
            <circle cx="5" cy="12" r="1.2" fill="currentColor" stroke="none" />
            <line x1="9.5" y1="12" x2="20" y2="12" />
            <circle cx="5" cy="17" r="1.2" fill="currentColor" stroke="none" />
            <line x1="9.5" y1="17" x2="20" y2="17" />
          </svg>
        </div>
      </div>

      {/* Chat Body */}
      <div
        style={{
          height: `${metrics.bodyHeight}px`,
          position: "relative",
          paddingLeft: `${metrics.bodyPaddingX}px`,
          paddingRight: `${metrics.bodyPaddingX}px`,
          paddingTop: `${metrics.bodyPaddingTop}px`,
          paddingBottom: `${metrics.bodyPaddingBottom}px`,
          boxSizing: "border-box",
          overflow: "hidden",
        }}
      >
        {frame.chunks.map((chunk, idx) => (
          <ChatChunkRow
            key={chunk.chunkId}
            chunk={chunk}
            prevChunk={idx > 0 ? frame.chunks[idx - 1] : null}
            metrics={metrics}
            conversation={conversation}
            presentation={presentation}
            assetsMap={assetsMap}
          />
        ))}
      </div>

      {/* Bottom Composer Bar */}
      <div
        style={{
          height: `${metrics.composerHeight}px`,
          backgroundColor: "#FFFFFF",
          borderTop: "1px solid #E2E8F0",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: `0 ${metrics.headerPaddingX}px`,
          color: "#64748B",
          flexShrink: 0,
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: `${metrics.headerGap}px`,
          }}
        >
          {/* Zalo Rounded-Square Sticker Smiley SVG */}
          <svg
            width={Math.round(iconSize * 1.04)}
            height={Math.round(iconSize * 1.04)}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
            <circle cx="9.2" cy="10" r="1" fill="currentColor" stroke="none" />
            <circle cx="14.8" cy="10" r="1" fill="currentColor" stroke="none" />
            <path d="M8.8 14.2c.9 1.3 2 1.9 3.2 1.9s2.3-.6 3.2-1.9" />
          </svg>
          <span
            style={{
              fontSize: `${metrics.composerFontSize}px`,
              color: "#94A3B8",
            }}
          >
            Tin nhắn
          </span>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: `${metrics.headerActionsGap}px`,
          }}
        >
          {/* Zalo Outlined 3-Dots Icon */}
          <svg
            width={iconSize}
            height={iconSize}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <circle cx="5.5" cy="12" r="1.9" />
            <circle cx="12" cy="12" r="1.9" />
            <circle cx="18.5" cy="12" r="1.9" />
          </svg>
          {/* Mic icon */}
          <svg
            width={iconSize}
            height={iconSize}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="9" y="3" width="6" height="10.5" rx="3" />
            <path d="M5.5 11.2a6.5 6.5 0 0 0 13 0" />
            <line x1="12" y1="17.7" x2="12" y2="21" />
            <line x1="9" y1="21" x2="15" y2="21" />
          </svg>
          {/* Image gallery icon */}
          <svg
            width={iconSize}
            height={iconSize}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3" y="4" width="18" height="16" rx="2.5" />
            <circle cx="8.5" cy="9.5" r="1.5" />
            <path d="M21 15l-5-5-6 6-3-3-4 4" />
          </svg>
        </div>
      </div>
    </div>
  );
}

export interface ExportPageCanvasProps {
  page: ExportPageLayout;
  conversation: ConversationSettings;
  presentation: PresentationSettings;
  assetsMap: Map<string, MediaAsset>;
}

export const ExportPageCanvas = React.forwardRef<
  HTMLDivElement,
  ExportPageCanvasProps
>(function ExportPageCanvas(
  { page, conversation, presentation, assetsMap },
  ref
) {
  const metrics = getFrameMetrics(
    presentation.exportMode,
    presentation.fontSize
  );

  return (
    <div
      ref={ref}
      data-testid={`export-page-canvas-${page.pageIndex}`}
      style={{
        width: `${metrics.pageWidth}px`,
        height: `${metrics.pageHeight}px`,
        display: "flex",
        flexDirection: "row",
        backgroundColor: "#CBD5E1",
        overflow: "hidden",
        boxSizing: "border-box",
      }}
    >
      {page.frames.map((frame, idx) => (
        <React.Fragment key={frame.frameIndex}>
          {idx > 0 && metrics.dividerWidth > 0 && (
            <div
              style={{
                width: `${metrics.dividerWidth}px`,
                height: `${metrics.pageHeight}px`,
                backgroundColor: "#94A3B8",
                flexShrink: 0,
              }}
            />
          )}
          <ChatSingleFrame
            frame={frame}
            metrics={metrics}
            conversation={conversation}
            presentation={presentation}
            assetsMap={assetsMap}
          />
        </React.Fragment>
      ))}
    </div>
  );
});
