// Tilemap2D.ts — simple orthographic tilemap renderer using SpriteBatch.

import { TextureAtlasGrid } from '../assets/TextureAtlas.ts';
import { SpriteBatch } from './webgl2/SpriteBatch.ts';

export class Tilemap2D {
  /** Tile indices (row-major), length = width * height */
  tiles: Uint16Array;
  /** Map size in tiles */
  width: number;
  height: number;
  /** Pixel size of a tile on screen */
  tileW: number;
  tileH: number;

  constructor(width: number, height: number, tileW: number, tileH: number) {
    this.width = width;
    this.height = height;
    this.tileW = tileW;
    this.tileH = tileH;
    this.tiles = new Uint16Array(width * height);
  }

  /** Fill with random indexes (for demo) */
  randomize(maxIndexExclusive: number) {
    for (let i = 0; i < this.tiles.length; i++) {
      this.tiles[i] = Math.floor(Math.random() * maxIndexExclusive);
    }
  }

  /** Draw the tilemap using given atlas and batch at screen origin (0,0). */
  draw(batch: SpriteBatch, atlas: TextureAtlasGrid, originX = 0, originY = 0) {
    let i = 0;
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++, i++) {
        const idx = this.tiles[i];
        const [u0, v0, u1, v1] = atlas.uvRect(idx);
        const px = originX + x * this.tileW + this.tileW * 0.5;
        const py = originY + y * this.tileH + this.tileH * 0.5;
        batch.draw(px, py, this.tileW, this.tileH, 0, 0, u0, v0, u1, v1);
      }
    }
  }

  drawVisible(
    batch: SpriteBatch,
    atlas: TextureAtlasGrid,
    viewX: number, viewY: number, viewW: number, viewH: number,
    originX = 0, originY = 0
  ) {
    const firstCol = Math.max(0, Math.floor((viewX - originX) / this.tileW));
    const firstRow = Math.max(0, Math.floor((viewY - originY) / this.tileH));
    const lastCol = Math.min(this.width - 1, Math.floor(((viewX + viewW) - originX) / this.tileW));
    const lastRow = Math.min(this.height - 1, Math.floor(((viewY + viewH) - originY) / this.tileH));

    for (let y = firstRow; y <= lastRow; y++) {
      for (let x = firstCol; x <= lastCol; x++) {
        const i = y * this.width + x;
        const idx = this.tiles[i];
        const [u0, v0, u1, v1] = atlas.uvRect(idx);
        const px = originX + x * this.tileW + this.tileW * 0.5;
        const py = originY + y * this.tileH + this.tileH * 0.5;
        batch.draw(px, py, this.tileW, this.tileH, 0, 0, u0, v0, u1, v1);
      }
    }
  }
}
