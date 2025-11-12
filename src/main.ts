import { Ticker } from './engine/core/Ticker.ts';
import { Input } from './engine/platform/Input.ts';
import { createGL, resizeCanvasToDisplaySize } from './engine/render/webgl2/GLContext.ts';
import { loadImageBitmap, createTexture2D } from './engine/assets/Texture.ts';
import { Camera2D } from './engine/render/Camera2D.ts';
import { SpriteBatch } from './engine/render/webgl2/SpriteBatch.ts';
import { TextureAtlasGrid } from './engine/assets/TextureAtlas.ts';
import { Tilemap2D } from './engine/render/Tilemap2D.ts';

// ARPG path (Diablo-like)
import { Entity } from './engine/game/Entity.ts';
import { PlayerController } from './engine/game/PlayerController.ts';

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

// --- GL / Input / Camera ---
const canvas = document.getElementById('app') as HTMLCanvasElement;
const gl = createGL(canvas);
const input = new Input();
const cam = new Camera2D(canvas.width, canvas.height);
const fpsCounter = new FPSCounter();

// --- SpriteBatch and textures ---
const batch = new SpriteBatch(gl);

// 1x1 atlas to feed Tilemap2D (UV always 0..1)
const atlas1x1 = new TextureAtlasGrid({
  texW: 64,
  texH: 64,
  cellW: 64,
  cellH: 64,
  cols: 1,
  rows: 1,
});

let grassTex: WebGLTexture | null = null;
let roadTex: WebGLTexture | null = null;
let treeTex: WebGLTexture | null = null;
let playerTex: WebGLTexture | null = null;

(async () => {
  const g = await loadImageBitmap('/grass64.png');  grassTex  = createTexture2D(gl, g);
  const r = await loadImageBitmap('/road64.png');   roadTex   = createTexture2D(gl, r);
  const t = await loadImageBitmap('/tree64.png');   treeTex   = createTexture2D(gl, t);
  const p = await loadImageBitmap('/player64.png'); playerTex = createTexture2D(gl, p);
})();

// --- World tilemaps (grass + road) ---
const TILE_SIZE = 64;
const WORLD_W = 200;
const WORLD_H = 200;

const grassMap = new Tilemap2D(WORLD_W, WORLD_H, TILE_SIZE, TILE_SIZE);
const roadMap  = new Tilemap2D(WORLD_W, WORLD_H, TILE_SIZE, TILE_SIZE);

// Fill grass with a single tile index 0
for (let i = 0; i < grassMap.tiles.length; i++) grassMap.tiles[i] = 0;

// Generate a simple road snake near the top of the world
function generateRoad() {
  // 65535 will mean "no road tile here"
  roadMap.tiles.fill(65535);

  let x = 2;
  let y = 5; // start closer to the top so we can see it early

  const steps = WORLD_W * 2;
  const rnd = (n: number) => Math.floor(Math.random() * n);

  for (let i = 0; i < steps; i++) {
    // Carve a 3-tiles-wide road at this x,y
    for (let wy = -1; wy <= 1; wy++) {
      const ty = y + wy;
      if (ty >= 0 && ty < WORLD_H) {
        const idx = ty * WORLD_W + x;
        roadMap.tiles[idx] = 0;
      }
    }

    // Bias movement to the right, with occasional up/down
    const dir = rnd(5);
    if (dir <= 2) x++;
    else if (dir === 3) y++;
    else y--;

    x = Math.max(1, Math.min(WORLD_W - 2, x));
    y = Math.max(1, Math.min(WORLD_H - 2, y));
  }
}
generateRoad();

// --- Entities ---
const player = new Entity(5 * TILE_SIZE, 6 * TILE_SIZE, 0);
const controller = new PlayerController(input, player);

// Trees as static props
type Tree = { x: number; y: number; w: number; h: number; angle: number };
const trees: Tree[] = [];
(function seedTrees() {
  const count = 300;
  const minDist = 80;
  for (let i = 0; i < count; i++) {
    let tries = 0;
    while (tries++ < 20) {
      const x = Math.random() * WORLD_W * TILE_SIZE;
      const y = Math.random() * WORLD_H * TILE_SIZE;
      const tx = Math.floor(x / TILE_SIZE);
      const ty = Math.floor(y / TILE_SIZE);
      const onRoad = roadMap.tiles[ty * WORLD_W + tx] !== 65535;
      if (onRoad) continue;

      let ok = true;
      for (const t of trees) {
        const dx = t.x - x, dy = t.y - y;
        if (dx * dx + dy * dy < minDist * minDist) { ok = false; break; }
      }
      if (ok) {
        trees.push({ x, y, w: 64, h: 64, angle: 0 });
        break;
      }
    }
  }
})();

// --- Camera follow (smooth) ---
const CAM_FOLLOW_STIFFNESS = 8.0;

function updateCameraFollow(dt: number) {
  const targetX = player.x - cam.viewportWidth * 0.5 / cam.zoom;
  const targetY = player.y - cam.viewportHeight * 0.5 / cam.zoom;

  const k = 1 - Math.exp(-CAM_FOLLOW_STIFFNESS * dt);
  cam.x += (targetX - cam.x) * k;
  cam.y += (targetY - cam.y) * k;

  const maxX = WORLD_W * TILE_SIZE - cam.viewportWidth / cam.zoom;
  const maxY = WORLD_H * TILE_SIZE - cam.viewportHeight / cam.zoom;
  cam.x = Math.max(0, Math.min(maxX, cam.x));
  cam.y = Math.max(0, Math.min(maxY, cam.y));
}

// --- Mouse wheel zoom + mid/right mouse pan ---
canvas.addEventListener('wheel', (e) => {
  const prev = cam.zoom;
  const factor = Math.exp(-e.deltaY * 0.001);
  cam.zoom = Math.min(3, Math.max(0.5, cam.zoom * factor));

  const cx = cam.x + cam.viewportWidth * 0.5 / prev;
  const cy = cam.y + cam.viewportHeight * 0.5 / prev;
  cam.x = cx - cam.viewportWidth * 0.5 / cam.zoom;
  cam.y = cy - cam.viewportHeight * 0.5 / cam.zoom;

  e.preventDefault();
}, { passive: false });

let isPanning = false;
let panStartX = 0, panStartY = 0, camStartX = 0, camStartY = 0;

canvas.addEventListener('mousedown', (e) => {
  if (e.button === 1 || e.button === 2) {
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

// --- Mouse look: track mouse world position ---
let mouseWorldX = player.x;
let mouseWorldY = player.y;

canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  const world = cam.screenToWorld(sx, sy);
  mouseWorldX = world.x;
  mouseWorldY = world.y;
});

// --- Update ---
function update(dtMs: number) {
  const dt = dtMs / 1000;

  // Player movement via keyboard
  controller.update(dt);

  // Mouse-look: always face toward mouse cursor
  const dx = mouseWorldX - player.x;
  const dy = mouseWorldY - player.y;
  if (dx !== 0 || dy !== 0) {
    player.angle = Math.atan2(dy, dx);
  }

  // Camera follow
  updateCameraFollow(dt);

  // Clamp camera to world bounds
  const maxX = WORLD_W * TILE_SIZE - cam.viewportWidth / cam.zoom;
  const maxY = WORLD_H * TILE_SIZE - cam.viewportHeight / cam.zoom;
  cam.x = Math.max(0, Math.min(maxX, cam.x));
  cam.y = Math.max(0, Math.min(maxY, cam.y));
}

// --- Render ---
function render(_alpha: number) {
  cam.updatePixelRatio();
  resizeCanvasToDisplaySize(gl);

  const w = (gl.canvas as HTMLCanvasElement).width;
  const h = (gl.canvas as HTMLCanvasElement).height;
  cam.viewportWidth = w;
  cam.viewportHeight = h;

  const viewProj = cam.getViewProjMatrix();

  gl.clearColor(0.08, 0.1, 0.12, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);

  const viewX = cam.x, viewY = cam.y, viewW = w / cam.zoom, viewH = h / cam.zoom;

  // PASS 1: grass background
  if (grassTex) {
    batch.begin();
    grassMap.drawVisible(batch, atlas1x1, viewX, viewY, viewW, viewH, 0, 0);
    batch.end(viewProj, grassTex);
  }

  // PASS 2: road
  if (roadTex) {
    batch.begin();
    const firstCol = Math.max(0, Math.floor(viewX / TILE_SIZE));
    const firstRow = Math.max(0, Math.floor(viewY / TILE_SIZE));
    const lastCol = Math.min(WORLD_W - 1, Math.floor((viewX + viewW) / TILE_SIZE));
    const lastRow = Math.min(WORLD_H - 1, Math.floor((viewY + viewH) / TILE_SIZE));
    for (let y = firstRow; y <= lastRow; y++) {
      for (let x = firstCol; x <= lastCol; x++) {
        const i = y * WORLD_W + x;
        if (roadMap.tiles[i] === 65535) continue;
        const px = x * TILE_SIZE + TILE_SIZE * 0.5;
        const py = y * TILE_SIZE + TILE_SIZE * 0.5;
        batch.draw(px, py, TILE_SIZE, TILE_SIZE, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1);
      }
    }
    batch.end(viewProj, roadTex);
  }

  // PASS 3: trees
  if (treeTex) {
    batch.begin();
    for (const t of trees) {
      if (t.x + 48 < viewX || t.x - 48 > viewX + viewW ||
          t.y + 48 < viewY || t.y - 48 > viewY + viewH) continue;
      batch.draw(t.x, t.y, t.w, t.h, t.angle, 2, 0, 0, 1, 1, 1, 1, 1, 1);
    }
    batch.end(viewProj, treeTex);
  }

  // PASS 4: player (rotated toward mouse)
  if (playerTex) {
    batch.begin();
    batch.draw(player.x, player.y, 64, 64, player.angle, 5, 0, 0, 1, 1, 1, 1, 1, 1);
    batch.end(viewProj, playerTex);
  }

  fpsCounter.tick();
}

// --- Main loop ---
new Ticker(60, update, render).start();

// --- Cleanup on hot-reload ---
if ((import.meta as any).hot) {
  (import.meta as any).hot.dispose(() => {
    if (grassTex)  gl.deleteTexture(grassTex);
    if (roadTex)   gl.deleteTexture(roadTex);
    if (treeTex)   gl.deleteTexture(treeTex);
    if (playerTex) gl.deleteTexture(playerTex);
    batch.destroy();
  });
}
