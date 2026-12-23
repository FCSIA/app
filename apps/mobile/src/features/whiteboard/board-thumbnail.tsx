import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import type Svg from "react-native-svg";
import { useMutation } from "@/lib/convex-react";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { CLIENT_WHITEBOARD_THUMBNAIL_CHARACTERS } from "~/apps/shared/chat/whiteboard-limits";
import { BoardPicture } from "./board-shapes";
import type { BoardElement } from "./elements";

const THUMBNAIL_DELAY_MS = 3_000;
const SIZE = { width: 320, height: 180 };

/**
 * Refreshes the board's list preview a moment after each save by drawing it
 * off screen. Previews are best effort; the board itself is already saved.
 */
export function BoardThumbnailWriter({
  boardId,
  elements,
  saveCount,
}: {
  boardId: Id<"clubWhiteboards">;
  elements: BoardElement[];
  saveCount: number;
}) {
  const setThumbnail = useMutation(api.clubs.whiteboards.setThumbnail);
  const svg = useRef<Svg>(null);
  const latest = useRef(elements);
  const [picture, setPicture] = useState<BoardElement[] | null>(null);
  useEffect(() => {
    latest.current = elements;
  }, [elements]);

  useEffect(() => {
    if (saveCount === 0) return;
    const timer = setTimeout(() => setPicture(latest.current), THUMBNAIL_DELAY_MS);
    return () => clearTimeout(timer);
  }, [saveCount]);

  if (!picture?.length) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      style={{ position: "absolute", left: -10_000 }}
      onLayout={() =>
        requestAnimationFrame(() =>
          svg.current?.toDataURL((base64: string) => {
            setPicture(null);
            const dataUrl = `data:image/png;base64,${base64.replace(/\s/g, "")}`;
            if (dataUrl.length <= CLIENT_WHITEBOARD_THUMBNAIL_CHARACTERS) {
              void setThumbnail({ boardId, dataUrl }).catch(() => {});
            }
          }, SIZE),
        )
      }
    >
      <BoardPicture elements={picture} {...SIZE} svgRef={svg} />
    </View>
  );
}
