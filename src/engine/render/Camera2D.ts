export class Camera2D {
  public x = 0;
  public y = 0;
  public zoom = 1;

  public viewportWidth: number;
  public viewportHeight: number;

  constructor(viewportWidth = 800, viewportHeight = 600) {
    this.viewportWidth = viewportWidth;
    this.viewportHeight = viewportHeight;
  }

  getProjectionMatrix(): Float32Array {
    const l = 0;
    const r = this.viewportWidth;
    const b = this.viewportHeight;
    const t = 0;
    const m = new Float32Array(16);
    m.set([
      2 / (r - l), 0, 0, 0,
      0, 2 / (t - b), 0, 0,
      0, 0, -1, 0,
      -(r + l) / (r - l), -(t + b) / (t - b), 0, 1,
    ]);
    return m;
  }
}
