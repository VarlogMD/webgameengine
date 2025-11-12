// SpriteBatch.ts — batched 2D sprite renderer (WebGL2 instancing) with per-instance UV rect and Z.

import { GLProgram } from './GLProgram.ts';

type Sprite = {
  x: number; y: number; w: number; h: number;
  angle: number; z: number;
  u0: number; v0: number; u1: number; v1: number;
};

export class SpriteBatch {
  private gl: WebGL2RenderingContext;

  // Base quad geometry (pos + uv in 0..1 local space)
  private quadVAO: WebGLVertexArrayObject | null = null;
  private quadVBO: WebGLBuffer | null = null;

  // Instance buffer:
  // layout(location=2) vec4 aTr0; // x,y,w,h
  // layout(location=3) vec4 aTr1; // angle,z,u0,v0
  // layout(location=4) vec2 aUV1; // u1,v1
  private instanceVBO: WebGLBuffer | null = null;
  private instanceCapacity = 0;
  private instanceStride = 10; // floats per instance
  private instanceData: Float32Array = new Float32Array(0);

  private program: GLProgram;
  private uProjection: WebGLUniformLocation | null = null;

  private sprites: Sprite[] = [];

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.program = new GLProgram(gl, SpriteBatch.vertSrc, SpriteBatch.fragSrc);
    this.uProjection = this.program.loc('uProjection');
    this.initGeometry();
  }

  begin() { this.sprites.length = 0; }

  // Draw with explicit UV rect (u0,v0,u1,v1). Z is for ordering (small numbers drawn first).
  draw(x: number, y: number, w: number, h: number, angle = 0, z = 0,
       u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
    this.sprites.push({ x, y, w, h, angle, z, u0, v0, u1, v1 });
  }

  end(projection: Float32Array, texture: WebGLTexture) {
    const gl = this.gl;
    let count = this.sprites.length;
    if (count === 0) return;

    // Stable sort by Z (optional; tweak for your needs)
    this.sprites.sort((a, b) => a.z - b.z);

    // Ensure capacity
    if (count > this.instanceCapacity) {
      this.instanceCapacity = Math.max(count, Math.ceil(this.instanceCapacity * 1.5) || 256);
      this.instanceData = new Float32Array(this.instanceCapacity * this.instanceStride);
      if (!this.instanceVBO) this.instanceVBO = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceVBO);
      gl.bufferData(gl.ARRAY_BUFFER, this.instanceData.byteLength, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
    }

    // Fill instance data
    for (let i = 0; i < count; i++) {
      const s = this.sprites[i];
      const base = i * this.instanceStride;
      // aTr0
      this.instanceData[base + 0] = s.x;
      this.instanceData[base + 1] = s.y;
      this.instanceData[base + 2] = s.w;
      this.instanceData[base + 3] = s.h;
      // aTr1
      this.instanceData[base + 4] = s.angle;
      this.instanceData[base + 5] = s.z;
      this.instanceData[base + 6] = s.u0;
      this.instanceData[base + 7] = s.v0;
      // aUV1
      this.instanceData[base + 8] = s.u1;
      this.instanceData[base + 9] = s.v1;
    }

    // Upload
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceVBO!);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instanceData.subarray(0, count * this.instanceStride));
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    // Bind state and draw
    this.program.use();
    gl.uniformMatrix4fv(this.uProjection, false, projection);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);

    gl.bindVertexArray(this.quadVAO);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
    gl.bindVertexArray(null);
  }

  destroy() {
    const gl = this.gl;
    this.program.destroy();
    if (this.quadVBO) gl.deleteBuffer(this.quadVBO);
    if (this.instanceVBO) gl.deleteBuffer(this.instanceVBO);
    if (this.quadVAO) gl.deleteVertexArray(this.quadVAO);
  }

  private initGeometry() {
    const gl = this.gl;

    // Interleaved quad: pos(2) + uv(2), local uv 0..1
    const quad = new Float32Array([
      //  x,     y,    u, v
      -0.5,  0.5,   0, 0,
      -0.5, -0.5,   0, 1,
       0.5, -0.5,   1, 1,

      -0.5,  0.5,   0, 0,
       0.5, -0.5,   1, 1,
       0.5,  0.5,   1, 0,
    ]);

    this.quadVAO = gl.createVertexArray();
    this.quadVBO = gl.createBuffer();
    this.instanceVBO = gl.createBuffer();

    gl.bindVertexArray(this.quadVAO);

    // Base quad
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVBO);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

    // aPos (location = 0)
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 4 * 4, 0);

    // aUV (location = 1)
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 4 * 4, 2 * 4);

    // Instance layout
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceVBO);

    // aTr0: x,y,w,h (location = 2)
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, this.instanceStride * 4, 0);
    gl.vertexAttribDivisor(2, 1);

    // aTr1: angle,z,u0,v0 (location = 3)
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, this.instanceStride * 4, 4 * 4);
    gl.vertexAttribDivisor(3, 1);

    // aUV1: u1,v1 (location = 4)
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 2, gl.FLOAT, false, this.instanceStride * 4, 8 * 4);
    gl.vertexAttribDivisor(4, 1);

    // Unbind
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  // Shader sources
  private static vertSrc = `#version 300 es
  precision highp float;
  layout(location=0) in vec2 aPos;   // local quad pos (-0.5..0.5)
  layout(location=1) in vec2 aUV;    // local uv (0..1)
  layout(location=2) in vec4 aTr0;   // x,y,w,h
  layout(location=3) in vec4 aTr1;   // angle,z,u0,v0
  layout(location=4) in vec2 aUV1;   // u1,v1
  out vec2 vUV;

  uniform mat4 uProjection;

  void main() {
    float x = aTr0.x, y = aTr0.y, w = aTr0.z, h = aTr0.w;
    float angle = aTr1.x;
    float u0 = aTr1.z, v0 = aTr1.w;
    float u1 = aUV1.x, v1 = aUV1.y;

    // Scale -> rotate -> translate
    vec2 p = aPos * vec2(w, h);
    float c = cos(angle), s = sin(angle);
    vec2 r = vec2(c*p.x - s*p.y, s*p.x + c*p.y);
    vec2 world = r + vec2(x, y);

    // Interpolate UVs within the rect
    vec2 uv = mix(vec2(u0, v0), vec2(u1, v1), aUV);

    gl_Position = uProjection * vec4(world, 0.0, 1.0);
    vUV = uv;
  }`;

  private static fragSrc = `#version 300 es
  precision highp float;
  in vec2 vUV;
  out vec4 outColor;
  uniform sampler2D uTex;
  void main() {
    outColor = texture(uTex, vUV);
  }`;
}
