// PlayerController.ts — controls an Entity using keyboard input.

import { Input } from '../platform/Input.ts';
import { Entity } from './Entity.ts';

export class PlayerController {
  private input: Input;
  private entity: Entity;

  constructor(input: Input, entity: Entity) {
    this.input = input;
    this.entity = entity;
  }

  update(dt: number) {
    const moveSpeed = this.entity.speed;
    let dx = 0, dy = 0;

    if (this.input.down('KeyW') || this.input.down('ArrowUp')) dy -= 1;
    if (this.input.down('KeyS') || this.input.down('ArrowDown')) dy += 1;
    if (this.input.down('KeyA') || this.input.down('ArrowLeft')) dx -= 1;
    if (this.input.down('KeyD') || this.input.down('ArrowRight')) dx += 1;

    if (dx || dy) {
      const len = Math.hypot(dx, dy);
      dx /= len; dy /= len;
      this.entity.x += dx * moveSpeed * dt;
      this.entity.y += dy * moveSpeed * dt;
      this.entity.angle = Math.atan2(dy, dx);
    }
  }
}
