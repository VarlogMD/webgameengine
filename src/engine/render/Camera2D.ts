// Camera2D.ts — pixel-space camera with pan, zoom and correct DPI handling.

export class Camera2D {
  public x = 0;
  public y = 0;
  public zoom = 1;

  public viewportWidth: number;
  public viewportHeight: number;

  public pixelRatio: number = window.devicePixelRatio || 1;

  constructor(viewportWidth = 800, viewportHeight = 600) {
    this.viewportWidth = viewportWidth;
    this.viewportHeight = viewportHeight;
  }

  /** Build an orthographic matrix (y-down), adjusted for zoom only. */
  getViewProjMatrix(): Float32Array {
    const l = 0;
    const r = this.viewportWidth;
    const b = this.viewportHeight;
    const t = 0;

    const ortho = [
      2 / (r - l), 0, 0, 0,
      0, 2 / (t - b), 0, 0,
      0, 0, -1, 0,
      -(r + l) / (r - l), -(t + b) / (t - b), 0, 1
    ];

    const zx = this.zoom;
    const zy = this.zoom;

    const m = new Float32Array(16);
    const s00 = ortho[0] * zx;
    const s11 = ortho[5] * zy;

    m[0] = s00; m[1] = 0;   m[2] = 0;  m[3] = 0;
    m[4] = 0;   m[5] = s11; m[6] = 0;  m[7] = 0;
    m[8] = 0;   m[9] = 0;   m[10] = ortho[10]; m[11] = 0;

    const tx = -(this.x) * (2 / (r - l)) * zx + ortho[12];
    const ty = -(this.y) * (2 / (t - b)) * zy + ortho[13];
    m[12] = tx;
    m[13] = ty;
    m[14] = 0;
    m[15] = 1;

    return m;
  }

  /** Convert screen pixel coords (0,0 top-left) to world coords. */
  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const pr = this.pixelRatio;
    const worldX = this.x + (sx * pr) / this.zoom;
    const worldY = this.y + (sy * pr) / this.zoom;
    return { x: worldX, y: worldY };
  }

  updatePixelRatio() {
    this.pixelRatio = window.devicePixelRatio || 1;
  }
}
