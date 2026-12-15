import type {
  ChatMessage,
  DisplayChunk,
  ExportPageLayout,
  FrameLayout,
  MediaAsset,
  MessageImageSlot,
  PresentationSettings,
  ReactionItem,
} from "@/types/seeding";
import { getFrameMetrics, type FrameMetrics } from "@/lib/frame-metrics";
import { buildFontFamilyCss } from "@/lib/defaults";

export function getVisibleReactions(reactions: ReactionItem[]): ReactionItem[] {
  return reactions.filter((r) => r.visible && r.count > 0 && r.emoji.trim().length > 0);
}

export function getImageSlotSize(
  kind: "image" | "album",
  slots: MessageImageSlot[],
  metrics: FrameMetrics,
  assetsMap: Map<string, MediaAsset>
): { containerWidth: number; singleSize?: { width: number; height: number }; tileHeight?: number; cols: number } {
  const innerFrameWidth = metrics.frameWidth - metrics.bodyPaddingX * 2;
  const avatarReserve = metrics.avatarSize + metrics.avatarGap;
  const maxBubbleWidth = Math.floor(
    (innerFrameWidth - avatarReserve) * (metrics.bubbleMaxWidthPercent / 100)
  );
  const albumWidth = Math.min(maxBubbleWidth, 720);

  if (kind === "image") {
    const first = slots[0];
    const asset = first?.assetId ? assetsMap.get(first.assetId) : undefined;
    const maxW = Math.min(maxBubbleWidth, 560);
    const maxH = 540;
    if (asset && asset.width > 0 && asset.height > 0) {
      const ratio = asset.width / asset.height;
      let width = maxW;
      let height = Math.round(width / ratio);
      if (height > maxH) {
        height = maxH;
        width = Math.max(120, Math.round(height * ratio));
      }
      return {
        containerWidth: width,
        singleSize: { width, height },
        cols: 1,
      };
    }
    const fallbackHeight = 340;
    return {
      containerWidth: maxW,
      singleSize: { width: maxW, height: fallbackHeight },
      cols: 1,
    };
  }

  const count = Math.max(1, slots.length);
  const cols = count === 1 ? 1 : count === 2 ? 2 : 3;
  const gap = 8;
  const tileWidth = Math.floor((albumWidth - gap * (cols - 1)) / cols);
  const tileHeight = Math.round(tileWidth * (cols === 3 ? 1.28 : 1.0));
  return {
    containerWidth: albumWidth,
    tileHeight,
    cols,
  };
}

function tokenizePreservingWhitespace(text: string): string[] {
  const matches = text.match(/\S+\s*|\s+/g);
  return matches ?? [text];
}

function createDomMeasurer(
  metrics: FrameMetrics,
  presentation: PresentationSettings,
  assetsMap: Map<string, MediaAsset>
) {
  const host = document.createElement("div");
  host.style.position = "fixed";
  host.style.left = "-99999px";
  host.style.top = "0";
  host.style.width = `${metrics.frameWidth}px`;
  host.style.visibility = "hidden";
  host.style.pointerEvents = "none";
  host.style.zIndex = "-1";
  host.style.fontFamily = buildFontFamilyCss(presentation.fontFamily);
  document.body.appendChild(host);

  const measureChunk = (chunk: DisplayChunk, topGap: number): number => {
    host.innerHTML = "";
    const wrapper = document.createElement("div");
    wrapper.style.width = `${metrics.frameWidth}px`;
    wrapper.style.paddingLeft = `${metrics.bodyPaddingX}px`;
    wrapper.style.paddingRight = `${metrics.bodyPaddingX}px`;
    wrapper.style.paddingTop = `${topGap}px`;
    wrapper.style.boxSizing = "border-box";

    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.alignItems = "flex-start";
    row.style.justifyContent =
      chunk.sender === "shop" ? "flex-end" : "flex-start";

    if (chunk.sender === "customer" && presentation.showAvatar) {
      const av = document.createElement("div");
      av.style.width = `${metrics.avatarSize}px`;
      av.style.height = `${metrics.avatarSize}px`;
      av.style.marginRight = `${metrics.avatarGap}px`;
      av.style.flexShrink = "0";
      row.appendChild(av);
    }

    const col = document.createElement("div");
    const maxBubbleW = Math.floor(
      (metrics.frameWidth -
        metrics.bodyPaddingX * 2 -
        (presentation.showAvatar ? metrics.avatarSize + metrics.avatarGap : 0)) *
        (metrics.bubbleMaxWidthPercent / 100)
    );
    col.style.maxWidth = `${maxBubbleW}px`;
    col.style.position = "relative";

    const visibleReactions = getVisibleReactions(chunk.reactions);
    const hasReactions = visibleReactions.length > 0;

    if (chunk.kind === "text") {
      const bubble = document.createElement("div");
      bubble.style.padding = `${metrics.bubblePaddingY}px ${metrics.bubblePaddingX}px`;
      bubble.style.borderRadius = `${metrics.bubbleRadius}px`;
      bubble.style.fontSize = `${metrics.effectiveFontSize}px`;
      bubble.style.lineHeight = `${metrics.lineHeight}`;
      bubble.style.whiteSpace = "pre-wrap";
      bubble.style.wordBreak = "break-word";
      bubble.style.overflowWrap = "anywhere";
      bubble.style.boxSizing = "border-box";

      if (chunk.isContinuation) {
        const cont = document.createElement("div");
        cont.style.fontSize = `${Math.max(11, Math.round(metrics.effectiveFontSize * 0.72))}px`;
        cont.style.marginBottom = "4px";
        cont.textContent = "(tiếp theo)";
        bubble.appendChild(cont);
      }

      const txt = document.createElement("div");
      txt.textContent = chunk.text || " ";
      bubble.appendChild(txt);

      if (chunk.hasMoreAfter) {
        const more = document.createElement("div");
        more.style.fontSize = `${Math.max(11, Math.round(metrics.effectiveFontSize * 0.72))}px`;
        more.style.marginTop = "4px";
        more.textContent = "… (xem tiếp khung sau)";
        bubble.appendChild(more);
      }

      if (presentation.showTimestamp && chunk.showTime && chunk.timestampText) {
        const timeEl = document.createElement("div");
        timeEl.style.fontSize = `${Math.max(11, Math.round(metrics.effectiveFontSize * 0.68))}px`;
        timeEl.style.marginTop = "8px";
        timeEl.textContent = chunk.timestampText;
        bubble.appendChild(timeEl);
      }

      col.appendChild(bubble);
    } else {
      const mediaLayout = getImageSlotSize(
        chunk.kind,
        chunk.images,
        metrics,
        assetsMap
      );

      if (chunk.text.trim()) {
        const cap = document.createElement("div");
        cap.style.padding = `${metrics.bubblePaddingY}px ${metrics.bubblePaddingX}px`;
        cap.style.fontSize = `${metrics.effectiveFontSize}px`;
        cap.style.lineHeight = `${metrics.lineHeight}`;
        cap.style.whiteSpace = "pre-wrap";
        cap.style.wordBreak = "break-word";
        cap.style.marginBottom = "8px";
        cap.textContent = chunk.text;
        col.appendChild(cap);
      }

      const mediaBox = document.createElement("div");
      mediaBox.style.width = `${mediaLayout.containerWidth}px`;
      if (chunk.kind === "image" && mediaLayout.singleSize) {
        mediaBox.style.height = `${mediaLayout.singleSize.height}px`;
      } else {
        const rows = Math.ceil(Math.max(1, chunk.images.length) / mediaLayout.cols);
        const gap = 8;
        const h =
          rows * (mediaLayout.tileHeight ?? 140) + Math.max(0, rows - 1) * gap;
        mediaBox.style.height = `${h}px`;
      }
      col.appendChild(mediaBox);

      if (presentation.showTimestamp && chunk.showTime && chunk.timestampText) {
        const pill = document.createElement("div");
        pill.style.marginTop = "8px";
        pill.style.fontSize = `${Math.max(11, Math.round(metrics.effectiveFontSize * 0.68))}px`;
        pill.textContent = chunk.timestampText;
        col.appendChild(pill);
      }
    }

    if (hasReactions) {
      const reactSpacer = document.createElement("div");
      reactSpacer.style.height = `${metrics.reactionHeightReserve}px`;
      col.appendChild(reactSpacer);
    }

    row.appendChild(col);
    wrapper.appendChild(row);
    host.appendChild(wrapper);

    return Math.ceil(wrapper.getBoundingClientRect().height);
  };

  const cleanup = () => {
    host.remove();
  };

  return { measureChunk, cleanup };
}

export function paginateMessages(
  messages: ChatMessage[],
  presentation: PresentationSettings,
  assetsMap: Map<string, MediaAsset>
): ExportPageLayout[] {
  const metrics = getFrameMetrics(presentation.exportMode, presentation.fontSize);

  if (typeof document === "undefined") {
    const chunks: DisplayChunk[] = messages.map((msg, idx) => ({
      chunkId: `${msg.id}_0`,
      messageId: msg.id,
      sender: msg.sender,
      kind: msg.kind,
      text: msg.text,
      isContinuation: false,
      hasMoreAfter: false,
      images: msg.images,
      timestampText: msg.timestampText,
      showTime: msg.showTime,
      reactions: msg.reactions,
      showAvatar: presentation.showAvatar && msg.sender === "customer",
      isFirstInGroup: idx === 0 || messages[idx - 1].sender !== msg.sender,
      isLastInGroup:
        idx === messages.length - 1 || messages[idx + 1].sender !== msg.sender,
    }));
    const frames: FrameLayout[] = [{ frameIndex: 0, chunks }];
    return buildPagesFromFrames(frames, presentation.exportMode);
  }

  const { measureChunk, cleanup } = createDomMeasurer(
    metrics,
    presentation,
    assetsMap
  );

  const frames: FrameLayout[] = [];
  let currentChunks: DisplayChunk[] = [];
  let usedHeight = 0;

  const pushCurrentFrame = () => {
    if (currentChunks.length > 0) {
      finalizeGroupFlags(currentChunks);
      frames.push({ frameIndex: frames.length, chunks: currentChunks });
      currentChunks = [];
      usedHeight = 0;
    }
  };

  try {
    for (let msgIdx = 0; msgIdx < messages.length; msgIdx++) {
      const msg = messages[msgIdx];

      const getTopGapFor = (chunksInFrame: DisplayChunk[]) => {
        if (chunksInFrame.length === 0) return 0;
        const prev = chunksInFrame[chunksInFrame.length - 1];
        return prev.sender === msg.sender
          ? metrics.sameSenderGap
          : metrics.turnGap;
      };

      const baseChunk: DisplayChunk = {
        chunkId: `${msg.id}_0`,
        messageId: msg.id,
        sender: msg.sender,
        kind: msg.kind,
        text: msg.text,
        isContinuation: false,
        hasMoreAfter: false,
        images: msg.images,
        timestampText: msg.timestampText,
        showTime: msg.showTime,
        reactions: msg.reactions,
        showAvatar: presentation.showAvatar && msg.sender === "customer",
        isFirstInGroup: true,
        isLastInGroup: true,
      };

      if (msg.kind !== "text") {
        const topGap = getTopGapFor(currentChunks);
        const h = measureChunk(baseChunk, topGap);
        if (
          currentChunks.length > 0 &&
          usedHeight + h > metrics.availableContentHeight
        ) {
          pushCurrentFrame();
        }
        const newTopGap = getTopGapFor(currentChunks);
        const newH = measureChunk(baseChunk, newTopGap);
        currentChunks.push(baseChunk);
        usedHeight += newH;

        if (msg.pageBreakAfter && msgIdx < messages.length - 1) {
          pushCurrentFrame();
        }
        continue;
      }

      // Text message: check if full text fits in remaining space or single frame
      const topGap = getTopGapFor(currentChunks);
      const fullHeightCurrent = measureChunk(baseChunk, topGap);

      if (usedHeight + fullHeightCurrent <= metrics.availableContentHeight) {
        currentChunks.push(baseChunk);
        usedHeight += fullHeightCurrent;
        if (msg.pageBreakAfter && msgIdx < messages.length - 1) {
          pushCurrentFrame();
        }
        continue;
      }

      // Does it fit cleanly on a fresh frame?
      const fullHeightFresh =
        currentChunks.length === 0 ? fullHeightCurrent : measureChunk(baseChunk, 0);
      if (fullHeightFresh <= metrics.availableContentHeight) {
        pushCurrentFrame();
        currentChunks.push(baseChunk);
        usedHeight = fullHeightFresh;
        if (msg.pageBreakAfter && msgIdx < messages.length - 1) {
          pushCurrentFrame();
        }
        continue;
      }

      // Oversized text message (> single frame height): split at word/line boundaries!
      let remainingText = msg.text;
      let partIndex = 0;

      while (remainingText.length > 0) {
        const isFirstPart = partIndex === 0;
        const gap = getTopGapFor(currentChunks);
        const availableHere = metrics.availableContentHeight - usedHeight;

        const tokens = tokenizePreservingWhitespace(remainingText);

        // Find maximum prefix of tokens that fits in `availableHere`
        const fitsTokens = (count: number, hasMore: boolean): number => {
          const candidateText = tokens.slice(0, count).join("").trimEnd();
          const testChunk: DisplayChunk = {
            ...baseChunk,
            chunkId: `${msg.id}_${partIndex}`,
            text: candidateText || " ",
            isContinuation: !isFirstPart,
            hasMoreAfter: hasMore,
            showTime: !hasMore && msg.showTime,
            reactions: hasMore ? [] : msg.reactions,
          };
          return measureChunk(testChunk, gap);
        };

        let low = 1;
        let high = tokens.length;
        let best = 0;

        while (low <= high) {
          const mid = Math.floor((low + high) / 2);
          const hasMore = mid < tokens.length;
          const h = fitsTokens(mid, hasMore);
          if (h <= availableHere) {
            best = mid;
            low = mid + 1;
          } else {
            high = mid - 1;
          }
        }

        // If nothing fits in the current partially-used frame, flush to next fresh frame
        if (best === 0 && currentChunks.length > 0) {
          pushCurrentFrame();
          continue;
        }

        // Even on a fresh frame, if 1 massive token overflows, force character slice
        if (best === 0) {
          const chars = Array.from(remainingText);
          let cLow = 1;
          let cHigh = chars.length;
          let cBest = 1;
          while (cLow <= cHigh) {
            const cMid = Math.floor((cLow + cHigh) / 2);
            const sliceText = chars.slice(0, cMid).join("");
            const h = measureChunk(
              {
                ...baseChunk,
                chunkId: `${msg.id}_${partIndex}`,
                text: sliceText,
                isContinuation: !isFirstPart,
                hasMoreAfter: cMid < chars.length,
                showTime: cMid === chars.length && msg.showTime,
                reactions: cMid === chars.length ? msg.reactions : [],
              },
              0
            );
            if (h <= metrics.availableContentHeight) {
              cBest = cMid;
              cLow = cMid + 1;
            } else {
              cHigh = cMid - 1;
            }
          }
          const partText = chars.slice(0, cBest).join("");
          const rest = chars.slice(cBest).join("");
          const chunk: DisplayChunk = {
            ...baseChunk,
            chunkId: `${msg.id}_${partIndex}`,
            text: partText,
            isContinuation: !isFirstPart,
            hasMoreAfter: rest.length > 0,
            showTime: rest.length === 0 && msg.showTime,
            reactions: rest.length === 0 ? msg.reactions : [],
          };
          currentChunks.push(chunk);
          usedHeight += measureChunk(chunk, 0);
          remainingText = rest;
          partIndex++;
          if (remainingText.length > 0) {
            pushCurrentFrame();
          }
          continue;
        }

        const partRaw = tokens.slice(0, best).join("");
        const restRaw = tokens.slice(best).join("");
        const hasMore = restRaw.trim().length > 0;
        const partText = hasMore ? partRaw.trimEnd() : partRaw;
        const chunk: DisplayChunk = {
          ...baseChunk,
          chunkId: `${msg.id}_${partIndex}`,
          text: partText,
          isContinuation: !isFirstPart,
          hasMoreAfter: hasMore,
          showTime: !hasMore && msg.showTime,
          reactions: hasMore ? [] : msg.reactions,
        };
        const h = measureChunk(chunk, gap);
        currentChunks.push(chunk);
        usedHeight += h;
        remainingText = hasMore ? restRaw.replace(/^\s+/, "") : "";
        partIndex++;

        if (remainingText.length > 0) {
          pushCurrentFrame();
        }
      }

      if (msg.pageBreakAfter && msgIdx < messages.length - 1) {
        pushCurrentFrame();
      }
    }

    pushCurrentFrame();
  } finally {
    cleanup();
  }

  if (frames.length === 0) {
    frames.push({ frameIndex: 0, chunks: [] });
  }

  return buildPagesFromFrames(frames, presentation.exportMode);
}

function finalizeGroupFlags(chunks: DisplayChunk[]) {
  for (let i = 0; i < chunks.length; i++) {
    const prev = i > 0 ? chunks[i - 1] : null;
    const next = i < chunks.length - 1 ? chunks[i + 1] : null;
    chunks[i].isFirstInGroup = !prev || prev.sender !== chunks[i].sender;
    chunks[i].isLastInGroup = !next || next.sender !== chunks[i].sender;
  }
}

function buildPagesFromFrames(
  frames: FrameLayout[],
  mode: "single" | "double"
): ExportPageLayout[] {
  if (mode === "single") {
    return frames.map((frame, pageIndex) => ({
      pageIndex,
      frames: [frame],
    }));
  }

  const pages: ExportPageLayout[] = [];
  for (let i = 0; i < frames.length; i += 2) {
    const left = frames[i];
    const right: FrameLayout = frames[i + 1] ?? {
      frameIndex: i + 1,
      chunks: [],
    };
    pages.push({
      pageIndex: pages.length,
      frames: [left, right],
    });
  }
  return pages;
}
