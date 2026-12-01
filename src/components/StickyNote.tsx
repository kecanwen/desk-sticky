import { useCallback, useRef, useState } from "react";
import { NOTE_HEIGHT, NOTE_WIDTH } from "../constants";
import type { Note, WallBounds } from "../types";
import { clampNote, clampResize } from "../lib/notes";
import { FlipIcon, TrashIcon } from "./NoteIcons";

type ResizeMode = "e" | "s" | "se";

interface StickyNoteProps {
  note: Note;
  flipped: boolean;
  selected: boolean;
  onSelect: (id: string) => void;
  onFlip: (id: string, flipped: boolean) => void;
  onFlipToBack: (id: string) => void;
  onPeel: (id: string) => void;
  getBounds: () => WallBounds;
  onText: (id: string, text: string) => void;
  onDetail: (id: string, detail: string) => void;
  onBringFront: (id: string) => number;
  onMoveLive: (id: string, x: number, y: number) => void;
  onMoveDone: (id: string) => void;
  onResizeLive: (id: string, width: number, height: number) => void;
  onResizeDone: (id: string) => void;
  onDropToDrawer: (id: string) => void;
  isOverDrawer: (clientX: number) => boolean;
  onDrawerHighlight: (ready: boolean) => void;
  focusFront?: boolean;
  focusBack?: boolean;
  onFocused?: () => void;
}

export function StickyNote({
  note,
  flipped,
  selected,
  onSelect,
  onFlip,
  onFlipToBack,
  onPeel,
  getBounds,
  onText,
  onDetail,
  onBringFront,
  onMoveLive,
  onMoveDone,
  onResizeLive,
  onResizeDone,
  onDropToDrawer,
  isOverDrawer,
  onDrawerHighlight,
  focusFront,
  focusBack,
  onFocused,
}: StickyNoteProps) {
  const elRef = useRef<HTMLElement>(null);
  const [dragging, setDragging] = useState(false);
  const [resizing, setResizing] = useState<ResizeMode | null>(null);
  const width = note.width ?? NOTE_WIDTH;
  const height = note.height ?? NOTE_HEIGHT;

  const handleFlipClick = useCallback(() => {
    onSelect(note.id);
    const next = !flipped;
    onFlip(note.id, next);
    if (next) onFlipToBack(note.id);
  }, [flipped, note.id, onFlip, onFlipToBack, onSelect]);

  const handlePeelClick = useCallback(() => {
    onSelect(note.id);
    onPeel(note.id);
  }, [note.id, onPeel, onSelect]);

  const onDragSurfacePointerDown = useCallback(
    (event: React.PointerEvent) => {
      if (event.button !== 0) return;
      if ((event.target as HTMLElement).closest("textarea, button")) return;

      onSelect(note.id);
      const el = elRef.current;
      if (!el) return;

      let moved = false;
      const pointerId = event.pointerId;
      const startX = event.clientX;
      const startY = event.clientY;
      const origX = note.x;
      const origY = note.y;
      const bounds = getBounds();

      const z = onBringFront(note.id);
      setDragging(true);
      el.style.zIndex = String(z);
      el.setPointerCapture(pointerId);

      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (Math.hypot(dx, dy) > 3) moved = true;
        const draft = { ...note, x: origX + dx, y: origY + dy };
        clampNote(draft, bounds);
        el.style.left = `${draft.x}px`;
        el.style.top = `${draft.y}px`;
        onMoveLive(note.id, draft.x, draft.y);
        onDrawerHighlight(isOverDrawer(ev.clientX));
      };

      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        setDragging(false);
        try {
          el.releasePointerCapture(pointerId);
        } catch {
          /* noop */
        }
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        onDrawerHighlight(false);

        if (moved && isOverDrawer(ev.clientX)) {
          onDropToDrawer(note.id);
          return;
        }
        if (moved) onMoveDone(note.id);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    },
    [
      isOverDrawer,
      note,
      onBringFront,
      onDrawerHighlight,
      onDropToDrawer,
      onMoveDone,
      onMoveLive,
      onSelect,
      getBounds,
    ],
  );

  const startResize = useCallback(
    (mode: ResizeMode) => (event: React.PointerEvent) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      event.preventDefault();
      onSelect(note.id);

      const el = elRef.current;
      if (!el) return;

      const pointerId = event.pointerId;
      const startX = event.clientX;
      const startY = event.clientY;
      const origW = note.width ?? NOTE_WIDTH;
      const origH = note.height ?? NOTE_HEIGHT;
      const originX = note.x;
      const originY = note.y;
      const bounds = getBounds();
      const cursor =
        mode === "e" ? "ew-resize" : mode === "s" ? "ns-resize" : "nwse-resize";

      onBringFront(note.id);
      setResizing(mode);
      document.body.style.cursor = cursor;
      el.setPointerCapture(pointerId);

      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        const next = clampResize(
          mode === "s" ? origW : origW + dx,
          mode === "e" ? origH : origH + dy,
          originX,
          originY,
          bounds,
        );
        el.style.width = `${next.width}px`;
        el.style.height = `${next.height}px`;
        onResizeLive(note.id, next.width, next.height);
      };

      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        setResizing(null);
        document.body.style.cursor = "";
        try {
          el.releasePointerCapture(pointerId);
        } catch {
          /* noop */
        }
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        onResizeDone(note.id);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    },
    [getBounds, note, onBringFront, onResizeDone, onResizeLive, onSelect],
  );

  return (
    <article
      ref={elRef}
      className={`note ${note.color}${selected ? " is-selected" : ""}${dragging ? " is-dragging" : ""}${resizing ? ` is-resizing is-resizing-${resizing}` : ""}`}
      data-id={note.id}
      style={{
        width,
        height,
        left: note.x,
        top: note.y,
        zIndex: note.z || 10,
        transform: `rotate(${note.rotation || 0}deg)`,
      }}
      onPointerDown={() => onSelect(note.id)}
    >
      <div className="note-paper" onPointerDown={onDragSurfacePointerDown}>
        <div
          className="note-actions"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="note-icon-btn note-icon-btn-flip"
            aria-label={flipped ? "回到正面" : "翻到背面写细节"}
            title={flipped ? "回到正面" : "翻到背面"}
            onClick={(e) => {
              e.stopPropagation();
              handleFlipClick();
            }}
          >
            <FlipIcon />
            <span className="note-flip-label" aria-hidden="true">
              {flipped ? "正" : "背"}
            </span>
          </button>
          <button
            type="button"
            className="note-icon-btn note-icon-btn-trash"
            aria-label="撕碎销毁"
            title="销毁"
            onClick={(e) => {
              e.stopPropagation();
              handlePeelClick();
            }}
          >
            <TrashIcon />
          </button>
        </div>

        <div className={`note-flip${flipped ? " is-flipped" : ""}`}>
          <div className="note-flip-inner">
            <div className="face face-front">
              <textarea
                ref={(node) => {
                  if (focusFront && node) {
                    node.focus();
                    onFocused?.();
                  }
                }}
                className="note-text"
                maxLength={80}
                placeholder="写一句"
                value={note.text}
                aria-label="便利贴正面"
                onFocus={() => onSelect(note.id)}
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) => onText(note.id, e.target.value)}
              />
            </div>
            <div className="face face-back">
              <textarea
                ref={(node) => {
                  if (focusBack && node) {
                    node.focus();
                    onFocused?.();
                  }
                }}
                className="note-detail"
                placeholder="写细节"
                value={note.detail}
                aria-label="便利贴背面"
                onFocus={() => onSelect(note.id)}
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) => onDetail(note.id, e.target.value)}
              />
            </div>
          </div>
        </div>
      </div>
      <div
        className="note-resize-e"
        title="拖动调整宽度"
        aria-label="拖动调整宽度"
        onPointerDown={startResize("e")}
      />
      <div
        className="note-resize-s"
        title="拖动调整高度"
        aria-label="拖动调整高度"
        onPointerDown={startResize("s")}
      />
      <div
        className="note-resize-se"
        title="拖动调整宽高"
        aria-label="拖动右下角调整宽高"
        onPointerDown={startResize("se")}
      >
        <svg className="note-resize-lip" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path
            d="M2.5 9.5 H9.5 V2.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            strokeLinecap="square"
          />
        </svg>
      </div>
    </article>
  );
}