// Entity.ts — basic movable game entity.

export class Entity {
  /** World position in pixels */
  x: number;
  y: number;
  /** Orientation (radians) */
  angle: number;
  /** Movement speed in pixels per second */
  speed: number;

  /** Sprite atlas index */
  spriteIndex: number;

  constructor(x: number, y: number, spriteIndex = 0) {
    this.x = x;
    this.y = y;
    this.angle = 0;
    this.speed = 180;
    this.spriteIndex = spriteIndex;
  }

  moveForward(dt: number) {
    this.x += Math.cos(this.angle) * this.speed * dt;
    this.y += Math.sin(this.angle) * this.speed * dt;
  }
}
