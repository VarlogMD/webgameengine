export class Ticker {
  private last = performance.now();
  private acc = 0;
  private readonly dt: number;

  private onUpdate: (dtMs: number) => void;
  private onRender: (alpha: number) => void;

  constructor(
    updatesPerSecond = 60,
    onUpdate: (dtMs: number) => void = () => {},
    onRender: (alpha: number) => void = () => {}
  ) {
    this.dt = 1000 / updatesPerSecond;
    this.onUpdate = onUpdate;
    this.onRender = onRender;
  }

  start() { requestAnimationFrame(this.loop); }

  private loop = (now: number) => {
    const frame = Math.min(now - this.last, 100);
    this.last = now;
    this.acc += frame;

    while (this.acc >= this.dt) {
      this.onUpdate(this.dt);
      this.acc -= this.dt;
    }
    const alpha = this.acc / this.dt;
    this.onRender(alpha);
    requestAnimationFrame(this.loop);
  };
}
