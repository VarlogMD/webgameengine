// TextureAtlas.ts — simple grid-based atlas helper.

export class TextureAtlasGrid {
  /** Texture pixel size */
  readonly texW: number;
  readonly texH: number;
  /** Cell pixel size */
  readonly cellW: number;
  readonly cellH: number;
  /** Grid size (columns × rows) */
  readonly cols: number;
  readonly rows: number;
  /** Optional padding between cells (in pixels) */
  readonly spacing: number;
  /** Optional outer margin (in pixels) */
  readonly margin: number;

  constructor(opts: {
    texW: number; texH: number;
    cellW: number; cellH: number;
    cols: number; rows: number;
    spacing?: number; margin?: number;
  }) {
    this.texW = opts.texW; this.texH = opts.texH;
    this.cellW = opts.cellW; this.cellH = opts.cellH;
    this.cols = opts.cols; this.rows = opts.rows;
    this.spacing = opts.spacing ?? 0;
    this.margin = opts.margin ?? 0;
  }

  /** Return [u0, v0, u1, v1] for tile index (row-major). */
  uvRect(index: number): [number, number, number, number] {
    const c = index % this.cols;
    const r = Math.floor(index / this.cols);
    const x = this.margin + c * (this.cellW + this.spacing);
    const y = this.margin + r * (this.cellH + this.spacing);
    const u0 = x / this.texW;
    const v0 = y / this.texH;
    const u1 = (x + this.cellW) / this.texW;
    const v1 = (y + this.cellH) / this.texH;
    return [u0, v0, u1, v1];
  }
}
