import {
  NAVIGATION_FRAGMENT_SHADER,
  NAVIGATION_REFERENCE_FRAGMENT_SHADER,
  NAVIGATION_VERTEX_SHADER,
} from "./navigationShader";
import { NAVIGATION_CONFIG, type NavigationState } from "./navigationPhysics";
/** Own every allocated GPU object, including partial/failed initializations. */
export function createNavigationGL(
  canvas: HTMLCanvasElement,
  referenceMaterial = false,
) {
  let gl: WebGLRenderingContext | null;
  try {
    gl = canvas.getContext("webgl", {
      premultipliedAlpha: true,
      alpha: true,
      antialias: false,
    });
  } catch {
    return null;
  }
  if (!gl) return null;
  const g = gl;
  const shaders: WebGLShader[] = [];
  let program: WebGLProgram | null = null,
    buffer: WebGLBuffer | null = null;
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    if (buffer) g.deleteBuffer(buffer);
    if (program) g.deleteProgram(program);
    shaders.forEach((shader) => g.deleteShader(shader));
  };
  try {
    const compile = (type: number, source: string) => {
      const shader = g.createShader(type);
      if (!shader) throw Error("Shader unavailable");
      shaders.push(shader);
      g.shaderSource(shader, source);
      g.compileShader(shader);
      if (!g.getShaderParameter(shader, g.COMPILE_STATUS))
        throw Error("Shader compilation failed");
      return shader;
    };
    const vs = compile(g.VERTEX_SHADER, NAVIGATION_VERTEX_SHADER),
      fs = compile(
        g.FRAGMENT_SHADER,
        import.meta.env.DEV && referenceMaterial
          ? NAVIGATION_REFERENCE_FRAGMENT_SHADER
          : NAVIGATION_FRAGMENT_SHADER,
      );
    program = g.createProgram();
    if (!program) throw Error("Program unavailable");
    g.attachShader(program, vs);
    g.attachShader(program, fs);
    g.linkProgram(program);
    if (!g.getProgramParameter(program, g.LINK_STATUS))
      throw Error("Program linking failed");
    g.useProgram(program);
    buffer = g.createBuffer();
    if (!buffer) throw Error("Buffer unavailable");
    g.bindBuffer(g.ARRAY_BUFFER, buffer);
    g.bufferData(
      g.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      g.STATIC_DRAW,
    );
    const attribute = g.getAttribLocation(program, "a");
    if (attribute < 0) throw Error("Attribute unavailable");
    g.enableVertexAttribArray(attribute);
    g.vertexAttribPointer(attribute, 2, g.FLOAT, false, 0, 0);
    const names = [
      "uRes",
      "uDpr",
      "uTime",
      "uPill",
      "uBlob",
      "uSy",
      "uRip",
      "uMouse",
      "uDark",
      "uAmb",
    ] as const;
    const u = Object.fromEntries(
      names.map((name) => [name, g.getUniformLocation(program!, name)]),
    ) as Record<(typeof names)[number], WebGLUniformLocation | null>;
    const blobs = new Float32Array(24),
      vertical = new Float32Array(6),
      ripples = new Float32Array(24);
    return {
      dispose,
      draw(s: NavigationState, dark: boolean) {
        if (disposed || g.isContextLost()) return false;
        const T = s.t,
          PAD = NAVIGATION_CONFIG.padding,
          dpr = Math.min(window.devicePixelRatio || 1, NAVIGATION_CONFIG.maxDpr);
        g.viewport(0, 0, g.drawingBufferWidth, g.drawingBufferHeight);
        g.uniform2f(u.uRes, s.w + PAD * 2, s.h + PAD * 2);
        g.uniform1f(u.uDpr, dpr);
        g.uniform1f(u.uTime, s.time);
        g.uniform4f(u.uPill, PAD, PAD, s.w, s.h);
        const sep = Math.abs(s.a.x - s.b.x),
          thin = Math.min(sep / (2 * (s.q + T.r) || 1), 1);
        const head = s.lead === 0 ? s.a : s.b,
          tail = s.lead === 0 ? s.b : s.a;
        blobs.fill(0);
        vertical.fill(1);
        ripples.fill(0);
        blobs.set([
          head.x,
          T.cy,
          s.q * (1 - 0.25 * thin),
          T.r * (1 - 0.12 * thin),
          tail.x,
          T.cy,
          s.q * (1 - 0.8 * thin),
          T.r * (1 - 0.5 * thin),
        ]);
        vertical[0] = vertical[1] = s.sy.s;
        s.sats
          .slice(0, 4)
          .forEach((drop, i) =>
            blobs.set([drop.x, drop.y, 0, drop.r], 8 + i * 4),
          );
        s.rips
          .slice(-6)
          .forEach((ripple, i) =>
            ripples.set([ripple.x, ripple.y, ripple.age, ripple.amp], i * 4),
          );
        g.uniform4fv(u.uBlob, blobs);
        g.uniform1fv(u.uSy, vertical);
        g.uniform4fv(u.uRip, ripples);
        g.uniform3f(u.uMouse, s.mouse.x, s.mouse.y, s.mouse.s);
        g.uniform1f(u.uDark, dark ? 1 : 0);
        g.uniform1f(u.uAmb, s.reduce ? 0 : 1);
        g.clearColor(0, 0, 0, 0);
        g.clear(g.COLOR_BUFFER_BIT);
        g.drawArrays(g.TRIANGLES, 0, 3);
        return true;
      },
    };
  } catch {
    dispose();
    return null;
  }
}
