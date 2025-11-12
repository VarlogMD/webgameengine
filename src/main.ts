import { Ticker } from './engine/core/Ticker.ts';
import { Input } from './engine/platform/Input.ts';
import { createGL, resizeCanvasToDisplaySize } from './engine/render/webgl2/GLContext.ts';
import { loadImageBitmap, createTexture2D, createSolidTexture } from './engine/assets/Texture.ts';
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
const tileInfoEl = document.getElementById('tileinfo'); // optional HUD element

// --- SpriteBatch and textures ---
const batch = new SpriteBatch(gl);
let tex: WebGLTexture | null = null;          // atlas or single texture
const whiteTex = createSolidTexture(gl, 255, 255, 255, 255); // 1x1 white for overlays
let atlas: TextureAtlasGrid | null = null;

(async () => {
  // Try to load a spritesheet; fall back to a single texture
  const img = await loadImageBitmap('/atlas.png').catch(async () => await loadImageBitmap('/tex.png'));
  tex = createTexture2D(gl, img);

  // Heuristic grid if no metadata yet
  const cols = img.width >= 256 ? 2 : 1;
  const rows = img.height >= 256 ? 2 : 1;
  atlas = new TextureAtlasGrid({
    texW: img.width, texH: img.height,
    cellW: Math.floor(img.width / cols),
    cellH: Math.floor(img.height / rows),
    cols, rows,
  });
})();

// --- World tilemap (bigger than viewport) ---
const TILE_SIZE = 64;
const WORLD_W = 200; // tiles
const WORLD_H = 200; // tiles
const tilemap = new Tilemap2D(WORLD_W, WORLD_H, TILE_SIZE, TILE_SIZE);

// Fill world with random tiles once atlas is known
let atlasReady = false;
const atlasWait = setInterval(() => {
  if (atlas) {
    tilemap.randomize(atlas.cols * atlas.rows);
    atlasReady = true;
    clearInterval(atlasWait);
  }
}, 16);

// --- Foreground demo entities (culled by camera anyway) ---
type Ent = { x: number; y: number; w: number; h: number; angle: number; rotSpeed: number; };
const ents: Ent[] = [];
(function seedEntities() {
  const count = 600;
  for (let i = 0; i < count; i++) {
    const wpx = 28 + Math.random() * 96;
    const hpx = 28 + Math.random() * 96;
    ents.push({
      x: Math.random() * WORLD_W * TILE_SIZE,
      y: Math.random() * WORLD_H * TILE_SIZE,
      w: wpx, h: hpx,
      angle: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() * 2 - 1) * 0.5,
    });
  }
})();

// --- Mouse wheel zoom / middle or right button pan ---
canvas.addEventListener('wheel', (e) => {
  // Zoom around the screen center
  const prev = cam.zoom;
  const factor = Math.exp(-e.deltaY * 0.001);
  cam.zoom = Math.min(3, Math.max(0.5, cam.zoom * factor));

  // Keep center world point approximately stable
  const cx = cam.x + cam.viewportWidth * 0.5 / prev;
  const cy = cam.y + cam.viewportHeight * 0.5 / prev;
  cam.x = cx - cam.viewportWidth * 0.5 / cam.zoom;
  cam.y = cy - cam.viewportHeight * 0.5 / cam.zoom;

  e.preventDefault();
}, { passive: false });

let isPanning = false;
let panStartX = 0, panStartY = 0, camStartX = 0, camStartY = 0;

canvas.addEventListener('mousedown', (e) => {
  if (e.button === 1 || e.button === 2) { // middle or right
    isPanning = true;
    panStartX = e.clientX; panStartY = e.clientY;
    camStartX = cam.x; camStartY = cam.y;
    e.preventDefault();
  }
});
window.addEventListener('mouseup', () => { isPanning = false; });
window.addEventListener('mousemove', (e) => {
  if (!isPanning) return;
  const dx = (e.clientX - panStartX) / cam.zoom;
  const dy = (e.clientY - panStartY) / cam.zoom;
  cam.x = camStartX - dx;
  cam.y = camStartY - dy;
});

// --- Keyboard pan (WASD/Arrows) ---
const PAN_SPEED = 600; // px/sec at zoom = 1

// --- Selection + hover state ---
let selectedTileX: number | null = null;
let selectedTileY: number | null = null;
let hoverTileX: number | null = null;
let hoverTileY: number | null = null;

// Click to select a tile
canvas.addEventListener('click', (e) => {
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  const world = cam.screenToWorld(sx, sy);
  const tx = Math.floor(world.x / TILE_SIZE);
  const ty = Math.floor(world.y / TILE_SIZE);
  if (tx >= 0 && ty >= 0 && tx < WORLD_W && ty < WORLD_H) {
    selectedTileX = tx;
    selectedTileY = ty;
  }
});

// Track hover tile under cursor
canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  const world = cam.screenToWorld(sx, sy);
  const tx = Math.floor(world.x / TILE_SIZE);
  const ty = Math.floor(world.y / TILE_SIZE);
  if (tx >= 0 && ty >= 0 && tx < WORLD_W && ty < WORLD_H) {
    hoverTileX = tx;
    hoverTileY = ty;
  } else {
    hoverTileX = hoverTileY = null;
  }
});

// --- Global rotation offset for demo entities (use [ / ] keys) ---
let globalAngleAdd = 0;

// --- Update ---
function update(dtMs: number) {
  const dt = dtMs / 1000;

  // Keyboard panning
  const left = input.down('ArrowLeft') || input.down('KeyA');
  const right = input.down('ArrowRight') || input.down('KeyD');
  const up = input.down('ArrowUp') || input.down('KeyW');
  const down = input.down('ArrowDown') || input.down('KeyS');
  const vx = (right ? 1 : 0) - (left ? 1 : 0);
  const vy = (down ? 1 : 0) - (up ? 1 : 0);
  if (vx || vy) {
    const speed = PAN_SPEED / cam.zoom;
    cam.x += vx * speed * dt;
    cam.y += vy * speed * dt;
  }

  // Demo rotation controls for entities
  const rotDir = (input.down('BracketRight') ? 1 : 0) - (input.down('BracketLeft') ? 1 : 0);
  globalAngleAdd += rotDir * dt * 1.5;
  for (const e of ents) e.angle += e.rotSpeed * dt + globalAngleAdd * dt;

  // Clamp camera to world bounds
  const maxX = WORLD_W * TILE_SIZE - cam.viewportWidth / cam.zoom;
  const maxY = WORLD_H * TILE_SIZE - cam.viewportHeight / cam.zoom;
  cam.x = Math.max(0, Math.min(maxX, cam.x));
  cam.y = Math.max(0, Math.min(maxY, cam.y));
}

// --- Render ---
function render(_alpha: number) {
  // Update DPR and backbuffer size
  cam.updatePixelRatio();
  resizeCanvasToDisplaySize(gl);

  // Update camera viewport to current backbuffer size
  const w = (gl.canvas as HTMLCanvasElement).width;
  const h = (gl.canvas as HTMLCanvasElement).height;
  cam.viewportWidth = w;
  cam.viewportHeight = h;

  const viewProj = cam.getViewProjMatrix();

  gl.clearColor(0.08, 0.1, 0.12, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);

  if (!tex || !atlas || !atlasReady) { 
    if (tileInfoEl) tileInfoEl.textContent = '';
    fpsCounter.tick(); 
    return; 
  }

  // View rectangle in world pixels (for culling)
  const viewX = cam.x, viewY = cam.y, viewW = w / cam.zoom, viewH = h / cam.zoom;

  // --- PASS 1: tilemap + entities (atlas texture) ---
  batch.begin();
  // Tilemap (visible region only)
  tilemap.drawVisible(batch, atlas, viewX, viewY, viewW, viewH, 0, 0);

  // Entities (simple culling)
  const objectIdx = (atlas.cols * atlas.rows > 1) ? 1 : 0;
  const [u0, v0, u1, v1] = atlas.uvRect(objectIdx);
  for (const e of ents) {
    if (e.x + e.w * 0.5 < viewX || e.x - e.w * 0.5 > viewX + viewW ||
        e.y + e.h * 0.5 < viewY || e.y - e.h * 0.5 > viewY + viewH) continue;
    // White color (no tint) for regular sprites
    batch.draw(e.x, e.y, e.w, e.h, e.angle, 1, u0, v0, u1, v1, 1, 1, 1, 1);
  }
  batch.end(viewProj, tex);

  // --- PASS 2: selected tile overlay (yellow, semi-transparent) ---
  if (selectedTileX !== null && selectedTileY !== null) {
    const cx = selectedTileX * TILE_SIZE + TILE_SIZE * 0.5;
    const cy = selectedTileY * TILE_SIZE + TILE_SIZE * 0.5;
    const r = 1.0, g = 0.9, b = 0.2, a = 0.35;
    batch.begin();
    batch.draw(cx, cy, TILE_SIZE, TILE_SIZE, 0, 10, 0, 0, 1, 1, r, g, b, a);
    batch.end(viewProj, whiteTex);
  }

  // --- PASS 3: hover tile overlay (cyan, semi-transparent) ---
  if (hoverTileX !== null && hoverTileY !== null) {
    const cx = hoverTileX * TILE_SIZE + TILE_SIZE * 0.5;
    const cy = hoverTileY * TILE_SIZE + TILE_SIZE * 0.5;
    const r = 0.2, g = 0.7, b = 1.0, a = 0.25;
    batch.begin();
    batch.draw(cx, cy, TILE_SIZE, TILE_SIZE, 0, 11, 0, 0, 1, 1, r, g, b, a);
    batch.end(viewProj, whiteTex);
  }

  // HUD: show hovered tile coords
  if (tileInfoEl) {
    if (hoverTileX !== null && hoverTileY !== null)
      tileInfoEl.textContent = `Tile: ${hoverTileX}, ${hoverTileY}`;
    else
      tileInfoEl.textContent = '';
  }

  fpsCounter.tick();
}

// --- Main loop ---
new Ticker(60, update, render).start();

// --- Cleanup on hot-reload ---
if ((import.meta as any).hot) {
  (import.meta as any).hot.dispose(() => {
    if (tex) gl.deleteTexture(tex);
    gl.deleteTexture(whiteTex);
    batch.destroy();
  });
}
