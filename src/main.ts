import { Ticker } from './engine/core/Ticker.ts';
import { Input } from './engine/platform/Input.ts';
import { createGL, resizeCanvasToDisplaySize } from './engine/render/webgl2/GLContext.ts';
import { loadImageBitmap, createTexture2D } from './engine/assets/Texture.ts';
import { Camera2D } from './engine/render/Camera2D.ts';
import { SpriteBatch } from './engine/render/webgl2/SpriteBatch.ts';
import { TextureAtlasGrid } from './engine/assets/TextureAtlas.ts';
import { Tilemap2D } from './engine/render/Tilemap2D.ts';

/** Simple on-screen FPS counter bound to <div id="fps"> */
class FPSCounter {
  private last = performance.now();
  private frames = 0;
  private fps = 0;
  private readonly el: HTMLElement | null;

  constructor(elementId = 'fps') {
    this.el = document.getElementById(elementId);
  }

  /** Call once per rendered frame */
  tick() {
    this.frames++;
    const now = performance.now();
    if (now - this.last >= 1000) {
      this.fps = this.frames;
      this.frames = 0;
      this.last = now;
      if (this.el) this.el.textContent = `${this.fps} FPS`;
    }
  }
}

// --- Setup: DOM / GL / Input / Camera ---
const canvas = document.getElementById('app') as HTMLCanvasElement;
const gl = createGL(canvas);
const input = new Input();
const cam = new Camera2D(canvas.width, canvas.height);
const fpsCounter = new FPSCounter();

// --- SpriteBatch and texture/atlas ---
const batch = new SpriteBatch(gl);
let tex: WebGLTexture | null = null;
let atlas: TextureAtlasGrid | null = null;

(async () => {
  // Try to load a spritesheet; fall back to a single texture
  const img = await loadImageBitmap('/atlas.png').catch(async () => await loadImageBitmap('/tex.png'));
  tex = createTexture2D(gl, img);

  // Heuristic grid if you didn't provide exact atlas metadata yet
  const cols = img.width >= 256 ? 2 : 1;
  const rows = img.height >= 256 ? 2 : 1;

  atlas = new TextureAtlasGrid({
    texW: img.width, texH: img.height,
    cellW: Math.floor(img.width / cols),
    cellH: Math.floor(img.height / rows),
    cols, rows,
  });
})();

// --- Tilemap covering the whole viewport ---
let tilemap: Tilemap2D | null = null;

function rebuildTilemapForViewport(w: number, h: number) {
  // Tune tile size for your art; 64 is a good neutral start
  const tileSize = 64;
  const mapW = Math.ceil(w / tileSize);
  const mapH = Math.ceil(h / tileSize);
  tilemap = new Tilemap2D(mapW, mapH, tileSize, tileSize);
  const maxIndex = atlas ? atlas.cols * atlas.rows : 1;
  tilemap.randomize(maxIndex);
}

// Build initial tilemap
rebuildTilemapForViewport(canvas.width, canvas.height);

// --- Dynamic foreground objects (entities) on top of the tilemap ---
type Ent = { x: number; y: number; w: number; h: number; angle: number; rotSpeed: number; };
const ents: Ent[] = [];

// Sprites-per-pixel density; increase for heavier load
let density = 0.00020;

/** Desired entity count for viewport */
function computeEntCount(w: number, h: number) {
  return Math.max(100, Math.floor(w * h * density));
}

/** Regenerate foreground entities to fill the viewport nicely */
function regenerateEntities(w: number, h: number) {
  ents.length = 0;
  const margin = 48;
  const count = computeEntCount(w, h);
  for (let i = 0; i < count; i++) {
    const sizeMin = 28, sizeMax = 96;
    const wpx = sizeMin + Math.random() * (sizeMax - sizeMin);
    const hpx = sizeMin + Math.random() * (sizeMax - sizeMin);
    ents.push({
      x: margin + Math.random() * Math.max(1, w - margin * 2),
      y: margin + Math.random() * Math.max(1, h - margin * 2),
      w: wpx,
      h: hpx,
      angle: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() * 2 - 1) * 0.5,
    });
  }
}

// Build initial entities
regenerateEntities(canvas.width, canvas.height);

// --- Optional hotkeys to tune density and rebuild ('+' / '-' / 'R') ---
window.addEventListener('keydown', (e) => {
  if (e.key === '+') { density *= 1.2; regenerateEntities(cam.viewportWidth, cam.viewportHeight); }
  if (e.key === '-') { density /= 1.2; regenerateEntities(cam.viewportWidth, cam.viewportHeight); }
  if (e.key.toLowerCase() === 'r') { regenerateEntities(cam.viewportWidth, cam.viewportHeight); rebuildTilemapForViewport(cam.viewportWidth, cam.viewportHeight); }
});

// --- Global state (adds/offsets rotation via arrow keys) ---
let globalAngleAdd = 0;

// --- Update ---
function update(dtMs: number) {
  const dt = dtMs / 1000;

  // Left/Right adjust global rotation offset
  const dir = (input.down('ArrowRight') ? 1 : 0) - (input.down('ArrowLeft') ? 1 : 0);
  globalAngleAdd += dir * dt * 1.5;

  // Apply per-entity rotation + global adjustment
  for (const e of ents) {
    e.angle += e.rotSpeed * dt + globalAngleAdd * dt;
  }
}

// --- Render ---
function render(_alpha: number) {
  resizeCanvasToDisplaySize(gl);

  // Update camera to current viewport; rebuild content on resize
  const w = (gl.canvas as HTMLCanvasElement).width;
  const h = (gl.canvas as HTMLCanvasElement).height;
  if (w !== cam.viewportWidth || h !== cam.viewportHeight) {
    cam.viewportWidth = w;
    cam.viewportHeight = h;
    rebuildTilemapForViewport(w, h);
    regenerateEntities(w, h);
  }
  const proj = cam.getProjectionMatrix();

  gl.clearColor(0.08, 0.1, 0.12, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);

  if (!tex || !atlas || !tilemap) { fpsCounter.tick(); return; }

  // --- Layer 0: tilemap background (z=0) ---
  batch.begin();
  tilemap.draw(batch, atlas, 0, 0);

  // --- Layer 1: foreground entities (z=1)
  const objectCellIndex = (atlas.cols * atlas.rows > 1) ? 1 : 0; // pick any cell for objects
  const [u0, v0, u1, v1] = atlas.uvRect(objectCellIndex);
  for (const e of ents) {
    batch.draw(e.x, e.y, e.w, e.h, e.angle, 1, u0, v0, u1, v1);
  }

  // Flush single instanced draw
  batch.end(proj, tex);

  // HUD
  fpsCounter.tick();
}

// --- Main loop ---
new Ticker(60, update, render).start();

// --- Cleanup on hot-reload ---
if ((import.meta as any).hot) {
  (import.meta as any).hot.dispose(() => {
    if (tex) gl.deleteTexture(tex);
    batch.destroy();
  });
}
