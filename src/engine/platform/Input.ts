export class Input {
  private keys = new Set<string>();
  constructor(target: HTMLElement | Window = window) {
    window.addEventListener('keydown', (e) => this.keys.add(e.code));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
  }
  down(code: string) { return this.keys.has(code); }
}
