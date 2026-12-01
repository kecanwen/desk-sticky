export type NoteColor = "red" | "orange" | "green";
export type NoteStatus = "wall" | "drawer";

export interface Note {
  id: string;
  text: string;
  detail: string;
  color: NoteColor;
  x: number;
  y: number;
  rotation: number;
  /** 缺省时用默认宽度，旧数据没有这个字段。 */
  width?: number;
  /** 缺省时用默认高度，旧数据没有这个字段。 */
  height?: number;
  z: number;
  status: NoteStatus;
  createdAt: number;
  updatedAt: number;
  completedAt: number | null;
}

export interface PendingColor {
  id: string;
  color: NoteColor;
}

export interface WallBounds {
  /** 可滚动内容宽度（一般等于可见宽度）。 */
  width: number;
  /** 可放置内容的高度，至少是可见高度；内容更高时包含已有便签。 */
  height: number;
  /** 墙上当前能看见的高度，整理时按这个高度来排。 */
  viewportHeight: number;
}