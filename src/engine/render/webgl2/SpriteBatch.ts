// SpriteBatch.ts — batched 2D sprite renderer (WebGL2 instancing) with per-instance UV, Z and color.

import { GLProgram } from './GLProgram.ts';

type Sprite = {
  x: number; y: number; w: number; h: number;
  angle: number; z: number;
  u0: number; v0: number; u1: number; v1: number;
  r: number; g: number; b: number; a: number;
};

export class SpriteBatch {
  private gl: WebGL2RenderingContext;

  private quadVAO: WebGLVertexArrayObject | null = null;
  private quadVBO: WebGLBuffer | null = null;

  private instanceVBO: WebGLBuffer | null = null;
  private instanceCapacity = 0;
  // Per-instance floats: tr0(4) + tr1(4) + uv1(2) + color(4) = 14
  private instanceStride = 14;
  private instanceData: Float32Array = new Float32Array(0);

  private program: GLProgram;
  private uViewProj: WebGLUniformLocation | null = null;

  private sprites: Sprite[] = [];

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.program = new GLProgram(gl, SpriteBatch.vertSrc, SpriteBatch.fragSrc);
    this.uViewProj = this.program.loc('uViewProj');
    this.initGeometry();
  }

  begin() { this.sprites.length = 0; }

  /** Draw a sprite with optional UV rect and RGBA color (multiplies texture). */
  draw(
    x: number, y: number, w: number, h: number,
    angle = 0, z = 0,
    u0 = 0, v0 = 0, u1 = 1, v1 = 1,
    r = 1, g = 1, b = 1, a = 1
  ) {
    this.sprites.push({ x, y, w, h, angle, z, u0, v0, u1, v1, r, g, b, a });
  }

  end(viewProj: Float32Array, texture: WebGLTexture) {
    const gl = this.gl;
    const count = this.sprites.length;
    if (count === 0) return;

    this.sprites.sort((a, b) => a.z - b.z);

    if (count > this.instanceCapacity) {
      this.instanceCapacity = Math.max(count, Math.ceil(this.instanceCapacity * 1.5) || 256);
      this.instanceData = new Float32Array(this.instanceCapacity * this.instanceStride);
      if (!this.instanceVBO) this.instanceVBO = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceVBO);
      gl.bufferData(gl.ARRAY_BUFFER, this.instanceData.byteLength, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
    }

    for (let i = 0; i < count; i++) {
      const s = this.sprites[i];
      const base = i * this.instanceStride;
      // aTr0: x,y,w,h
      this.instanceData[base + 0] = s.x;
      this.instanceData[base + 1] = s.y;
      this.instanceData[base + 2] = s.w;
      this.instanceData[base + 3] = s.h;
      // aTr1: angle,z,u0,v0
      this.instanceData[base + 4] = s.angle;
      this.instanceData[base + 5] = s.z;
      this.instanceData[base + 6] = s.u0;
      this.instanceData[base + 7] = s.v0;
      // aUV1: u1,v1
      this.instanceData[base + 8] = s.u1;
      this.instanceData[base + 9] = s.v1;
      // aColor: r,g,b,a
      this.instanceData[base + 10] = s.r;
      this.instanceData[base + 11] = s.g;
      this.instanceData[base + 12] = s.b;
      this.instanceData[base + 13] = s.a;
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceVBO!);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instanceData.subarray(0, count * this.instanceStride));
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    this.program.use();
    gl.uniformMatrix4fv(this.uViewProj, false, viewProj);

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

    // Quad in local space, adapted for Y-down world:
    // top has negative Y, bottom has positive Y.
    const quad = new Float32Array([
      //  x     y      u  v
      -0.5, -0.5,   0, 0,  // top-left
      -0.5,  0.5,   0, 1,  // bottom-left
      0.5,  0.5,   1, 1,  // bottom-right

      -0.5, -0.5,   0, 0,  // top-left
      0.5,  0.5,   1, 1,  // bottom-right
      0.5, -0.5,   1, 0,  // top-right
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

    // Instance buffer layout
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

    // aColor: r,g,b,a (location = 5)
    gl.enableVertexAttribArray(5);
    gl.vertexAttribPointer(5, 4, gl.FLOAT, false, this.instanceStride * 4, 10 * 4);
    gl.vertexAttribDivisor(5, 1);

    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  private static vertSrc = `#version 300 es
  precision highp float;
  layout(location=0) in vec2 aPos;   // local quad pos (-0.5..0.5)
  layout(location=1) in vec2 aUV;    // local uv (0..1)
  layout(location=2) in vec4 aTr0;   // x,y,w,h
  layout(location=3) in vec4 aTr1;   // angle,z,u0,v0
  layout(location=4) in vec2 aUV1;   // u1,v1
  layout(location=5) in vec4 aColor; // r,g,b,a
  out vec2 vUV;
  out vec4 vColor;

  uniform mat4 uViewProj;

  void main() {
    float x = aTr0.x, y = aTr0.y, w = aTr0.z, h = aTr0.w;
    float angle = aTr1.x;
    float u0 = aTr1.z, v0 = aTr1.w;
    float u1 = aUV1.x, v1 = aUV1.y;

    vec2 p = aPos * vec2(w, h);
    float c = cos(angle), s = sin(angle);
    vec2 r = vec2(c*p.x - s*p.y, s*p.x + c*p.y);
    vec2 world = r + vec2(x, y);

    vec2 uv = mix(vec2(u0, v0), vec2(u1, v1), aUV);

    gl_Position = uViewProj * vec4(world, 0.0, 1.0);
    vUV = uv;
    vColor = aColor;
  }`;

  private static fragSrc = `#version 300 es
  precision highp float;
  in vec2 vUV;
  in vec4 vColor;
  out vec4 outColor;
  uniform sampler2D uTex;
  void main() {
    vec4 texel = texture(uTex, vUV);
    outColor = texel * vColor;
  }`;
}
