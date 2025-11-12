export class GLProgram {
  public gl: WebGL2RenderingContext;
  public program: WebGLProgram;

  constructor(gl: WebGL2RenderingContext, vertSrc: string, fragSrc: string) {
    this.gl = gl;
    this.program = GLProgram.linkProgram(gl, vertSrc, fragSrc);
  }

  static compileShader(gl: WebGL2RenderingContext, type: number, src: string) {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error(`Shader compile error: ${log}\nSource:\n${src}`);
    }
    return sh;
  }

  static linkProgram(gl: WebGL2RenderingContext, vertSrc: string, fragSrc: string) {
    const vs = this.compileShader(gl, gl.VERTEX_SHADER, vertSrc);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog);
      gl.deleteProgram(prog);
      throw new Error(`Program link error: ${log}`);
    }
    return prog;
  }

  use() { this.gl.useProgram(this.program); }
  loc(name: string) { return this.gl.getUniformLocation(this.program, name); }
  attrib(name: string) { return this.gl.getAttribLocation(this.program, name); }
  destroy() { this.gl.deleteProgram(this.program); }
}
