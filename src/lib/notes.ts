import {
  COLORS,
  MAX_OVERLAP,
  MIN_NOTE_H,
  MIN_NOTE_W,
  NOTE_HEIGHT,
  NOTE_WIDTH,
  STORAGE_KEY,
  TIDY_GAP,
  TIDY_PAD,
} from "../constants";
import type { Note, NoteColor, WallBounds } from "../types";

/** 三列锚点色相：红、橙、绿。用来把意外颜色就近收进某一列。 */
const COLUMN_ANCHOR_HUE = [6, 34, 100] as const;

const ACHROMATIC = new Set([
  "gray",
  "grey",
  "black",
  "white",
  "silver",
  "transparent",
]);

/** 常见色名 → 色相。没有的名字、以及无彩色，整理时归入中间列。 */
const NAMED_HUE: Record<string, number> = {
  pink: 346,
  hotpink: 330,
  crimson: 348,
  rose: 350,
  maroon: 0,
  ruby: 350,
  coral: 16,
  salmon: 6,
  tomato: 9,
  brown: 28,
  chocolate: 30,
  yellow: 55,
  gold: 46,
  amber: 42,
  khaki: 54,
  lime: 85,
  olive: 82,
  teal: 174,
  emerald: 150,
  mint: 150,
  cyan: 180,
  aqua: 180,
  blue: 220,
  navy: 230,
  indigo: 255,
  purple: 280,
  violet: 275,
  magenta: 300,
  fuchsia: 300,
};

export function noteWidth(note: { width?: number }): number {
  return note.width ?? NOTE_WIDTH;
}

export function noteHeight(note: { height?: number }): number {
  return note.height ?? NOTE_HEIGHT;
}

export function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function isNoteColor(value: string): value is NoteColor {
  return (COLORS as readonly string[]).includes(value);
}

function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
}

function rgbToHue(r: number, g: number, b: number): number | null {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta < 0.08) return null;
  let hue: number;
  if (max === r) hue = ((g - b) / delta) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  hue *= 60;
  if (hue < 0) hue += 360;
  return hue;
}

function hexToHue(hex: string): number | null {
  let body = hex.slice(1);
  if (body.length === 3) {
    body = body
      .split("")
      .map((ch) => ch + ch)
      .join("");
  }
  if (body.length !== 6 || /[^0-9a-f]/.test(body)) return null;
  return rgbToHue(
    parseInt(body.slice(0, 2), 16) / 255,
    parseInt(body.slice(2, 4), 16) / 255,
    parseInt(body.slice(4, 6), 16) / 255,
  );
}

function hueOf(color: string): number | null {
  if (ACHROMATIC.has(color)) return null;
  if (color in NAMED_HUE) return NAMED_HUE[color];
  if (color.startsWith("#")) return hexToHue(color);
  return null;
}

/** 0 左（红）、1 中（橙）、2 右（绿）。无法识别的颜色归入中间列，避免漏排。 */
export function tidyColumnIndex(color: string): 0 | 1 | 2 {
  const key = color.trim().toLowerCase();
  if (key === "red") return 0;
  if (key === "orange") return 1;
  if (key === "green") return 2;
  const hue = hueOf(key);
  if (hue == null) return 1;
  let best: 0 | 1 | 2 = 1;
  let bestDist = Infinity;
  for (let i = 0; i < COLUMN_ANCHOR_HUE.length; i += 1) {
    const dist = hueDistance(hue, COLUMN_ANCHOR_HUE[i]);
    if (dist < bestDist) {
      bestDist = dist;
      best = i as 0 | 1 | 2;
    }
  }
  return best;
}

export function nearestNoteColor(color: string): NoteColor {
  return COLORS[tidyColumnIndex(color)];
}

function sanitizeSize(value: unknown): number | undefined {
  if (typeof value !== "number" && typeof value !== "string") return undefined;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return undefined;
  const rounded = Math.round(n);
  if (rounded < 48 || rounded > 2400) return undefined;
  return rounded;
}

export function normalizeNotes(raw: unknown[]): Note[] {
  return raw.map((item) => {
    const n = item as Note;
    const rawColor = typeof n.color === "string" ? n.color.trim().toLowerCase() : "";
    n.color = isNoteColor(rawColor) ? rawColor : nearestNoteColor(rawColor);
    if (n.status !== "drawer") n.status = "wall";
    n.z = Number(n.z) || 10;
    n.rotation = Number.isFinite(n.rotation) ? n.rotation : rand(-4, 4);
    const width = sanitizeSize(n.width);
    const height = sanitizeSize(n.height);
    if (width == null) delete n.width;
    else n.width = width;
    if (height == null) delete n.height;
    else n.height = height;
    return n;
  });
}

export function loadNotesFromStorage(): { notes: Note[]; topZ: number } {
  let notes: Note[] = [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const data = raw ? JSON.parse(raw) : { notes: [] };
    notes = Array.isArray(data.notes) ? normalizeNotes(data.notes) : [];
  } catch {
    notes = [];
  }
  const topZ = notes.reduce((max, n) => Math.max(max, n.z || 0), 10);
  return { notes, topZ };
}

export function saveNotesToStorage(notes: Note[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ notes }));
}

export function clampNote(n: Note, bounds: WallBounds): void {
  const w = noteWidth(n);
  const h = noteHeight(n);
  const maxX = Math.max(0, bounds.width - w);
  const maxY = Math.max(0, bounds.height - h);
  n.x = Math.min(maxX, Math.max(0, n.x));
  n.y = Math.min(maxY, Math.max(0, n.y));
}

type Box = { x: number; y: number; width?: number; height?: number };

export function overlapRatio(a: Box, b: Box): number {
  const aw = noteWidth(a);
  const ah = noteHeight(a);
  const bw = noteWidth(b);
  const bh = noteHeight(b);
  const w = Math.max(0, Math.min(a.x + aw, b.x + bw) - Math.max(a.x, b.x));
  const h = Math.max(0, Math.min(a.y + ah, b.y + bh) - Math.max(a.y, b.y));
  const denom = Math.min(aw * ah, bw * bh) || 1;
  return (w * h) / denom;
}

export function unspreadNotes(notes: Note[], bounds: WallBounds): Note[] {
  const next = notes.map((n) => ({ ...n }));
  const wallNotes = next.filter((n) => n.status === "wall");
  wallNotes.forEach((n) => clampNote(n, bounds));

  for (let iter = 0; iter < 50; iter += 1) {
    let moved = false;
    for (let i = 0; i < wallNotes.length; i += 1) {
      for (let j = i + 1; j < wallNotes.length; j += 1) {
        const a = wallNotes[i];
        const b = wallNotes[j];
        if (overlapRatio(a, b) <= MAX_OVERLAP) continue;
        const dx =
          b.x + noteWidth(b) / 2 - (a.x + noteWidth(a) / 2) || 12;
        const dy =
          b.y + noteHeight(b) / 2 - (a.y + noteHeight(a) / 2) || 8;
        const len = Math.hypot(dx, dy) || 1;
        b.x += (dx / len) * 20;
        b.y += (dy / len) * 20;
        clampNote(b, bounds);
        moved = true;
      }
    }
    if (!moved) break;
  }
  return next;
}

export function findFreeSpot(
  notes: Note[],
  bounds: WallBounds,
): { x: number; y: number } {
  const wallNotes = notes.filter((n) => n.status === "wall");
  const spanH = Math.max(NOTE_HEIGHT, bounds.viewportHeight || bounds.height);
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const x = rand(12, Math.max(12, bounds.width - NOTE_WIDTH - 12));
    const y = rand(12, Math.max(12, spanH - NOTE_HEIGHT - 12));
    const probe = { x, y, width: NOTE_WIDTH, height: NOTE_HEIGHT };
    if (wallNotes.every((n) => overlapRatio(n, probe) <= 0.2)) return { x, y };
  }
  return {
    x: rand(20, Math.max(20, bounds.width - NOTE_WIDTH - 20)),
    y: rand(20, Math.max(20, spanH - NOTE_HEIGHT - 20)),
  };
}

export function redNotes(notes: Note[]): Note[] {
  return notes.filter((n) => n.status === "wall" && n.color === "red");
}

export function wallBoundsFromEl(el: HTMLElement | null): WallBounds {
  if (!el || el.clientWidth < 40 || el.clientHeight < 40) {
    return {
      width: NOTE_WIDTH * 3,
      height: NOTE_HEIGHT * 2,
      viewportHeight: NOTE_HEIGHT * 2,
    };
  }
  const viewportHeight = el.clientHeight;
  return {
    width: el.clientWidth,
    height: viewportHeight,
    viewportHeight,
  };
}

/** 高度至少包住已经摆到可视区域下面的便签，避免整理结果在下次打开时被挤回去叠在一起。 */
export function boundsForNotes(el: HTMLElement | null, notes: Note[]): WallBounds {
  const base = wallBoundsFromEl(el);
  let bottom = base.viewportHeight;
  for (const note of notes) {
    if (note.status !== "wall") continue;
    bottom = Math.max(bottom, note.y + noteHeight(note));
  }
  return {
    width: base.width,
    height: bottom,
    viewportHeight: base.viewportHeight,
  };
}

interface PlacedNote {
  note: Note;
  x: number;
  y: number;
  w: number;
  h: number;
  clampedWidth: boolean;
}

function packColumn(
  group: Note[],
  index: number,
  colW: number,
  gap: number,
): PlacedNote[] {
  const left = index * colW + TIDY_PAD;
  const right = (index + 1) * colW - TIDY_PAD;
  const available = Math.max(1, right - left);
  const placed: PlacedNote[] = [];
  let x = left;
  let y = TIDY_PAD;
  let rowH = 0;

  for (const note of group) {
    const naturalW = noteWidth(note);
    const h = noteHeight(note);
    const w = Math.min(naturalW, available);
    if (x > left && x + w > right + 0.01) {
      x = left;
      y += rowH + gap;
      rowH = 0;
    }
    placed.push({
      note,
      x,
      y,
      w,
      h,
      clampedWidth: w < naturalW - 0.5,
    });
    x += w + gap;
    rowH = Math.max(rowH, h);
  }
  return placed;
}

function columnOverflows(columns: PlacedNote[][], viewportH: number): boolean {
  const limit = viewportH - TIDY_PAD;
  return columns.some((col) => col.some((p) => p.y + p.h > limit + 0.5));
}

/**
 * 把墙上的便利贴收成三等分竖列：红在左，橙在中，绿在右。
 * 自定义宽高会保留；宽度超出该列时压到列内。其它颜色按色相就近进入这三列。
 */
export function tidyNotes(notes: Note[], bounds: WallBounds): Note[] {
  const next = notes.map((n) => ({ ...n }));
  const viewportH = Math.max(
    MIN_NOTE_H,
    bounds.viewportHeight || bounds.height,
  );
  const groups: Note[][] = [[], [], []];
  for (const note of next) {
    if (note.status !== "wall") continue;
    groups[tidyColumnIndex(note.color)].push(note);
  }
  for (const group of groups) {
    group.sort((a, b) => a.y - b.y || a.x - b.x || a.createdAt - b.createdAt);
  }

  const packAll = (width: number, gap: number) => {
    const colW = width / 3;
    return groups.map((group, index) => packColumn(group, index, colW, gap));
  };

  let packed = packAll(bounds.width, TIDY_GAP);
  if (columnOverflows(packed, viewportH)) {
    const width = Math.max(120, bounds.width - 14);
    for (const gap of [TIDY_GAP, 10, 6]) {
      packed = packAll(width, gap);
      if (!columnOverflows(packed, viewportH)) break;
    }
  }

  const now = Date.now();
  for (const column of packed) {
    for (const item of column) {
      item.note.x = Math.round(item.x);
      item.note.y = Math.round(item.y);
      item.note.rotation = 0;
      item.note.updatedAt = now;
      if (item.clampedWidth) item.note.width = Math.round(item.w);
    }
  }
  return next;
}

export function clampResize(
  width: number,
  height: number,
  originX: number,
  originY: number,
  bounds: WallBounds,
): { width: number; height: number } {
  const maxW = Math.max(MIN_NOTE_W, bounds.width - originX);
  const maxH = Math.max(
    MIN_NOTE_H,
    Math.min(bounds.viewportHeight || bounds.height, bounds.height - originY),
  );
  return {
    width: Math.round(Math.min(maxW, Math.max(MIN_NOTE_W, width))),
    height: Math.round(Math.min(maxH, Math.max(MIN_NOTE_H, height))),
  };
}
