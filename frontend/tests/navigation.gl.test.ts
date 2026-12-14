import { describe, expect, test } from "bun:test";
import { createNavigationGL } from "../src/features/landing/navigation/navigationGL";
import {
  makeNavigationState,
  navigationTarget,
} from "../src/features/landing/navigation/navigationPhysics";

function fixture(
  fail: "context" | "compile" | "link" | "program" | "buffer" | null = null,
) {
  let id = 0,
    lost = false;
  const allocated = {
    shaders: [] as number[],
    programs: [] as number[],
    buffers: [] as number[],
  };
  const deleted = {
    shaders: [] as number[],
    programs: [] as number[],
    buffers: [] as number[],
  };
  const g: any = {
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    COMPILE_STATUS: 3,
    LINK_STATUS: 4,
    ARRAY_BUFFER: 5,
    STATIC_DRAW: 6,
    FLOAT: 7,
    COLOR_BUFFER_BIT: 8,
    TRIANGLES: 9,
    drawingBufferWidth: 840,
    drawingBufferHeight: 160,
    createShader() {
      const x = ++id;
      allocated.shaders.push(x);
      return x;
    },
    shaderSource() {},
    compileShader() {},
    getShaderParameter() {
      return fail !== "compile";
    },
    deleteShader(x: number) {
      deleted.shaders.push(x);
    },
    createProgram() {
      if (fail === "program") return null;
      const x = ++id;
      allocated.programs.push(x);
      return x;
    },
    attachShader() {},
    linkProgram() {},
    getProgramParameter() {
      return fail !== "link";
    },
    useProgram() {},
    deleteProgram(x: number) {
      deleted.programs.push(x);
    },
    createBuffer() {
      if (fail === "buffer") return null;
      const x = ++id;
      allocated.buffers.push(x);
      return x;
    },
    bindBuffer() {},
    bufferData() {},
    deleteBuffer(x: number) {
      deleted.buffers.push(x);
    },
    getAttribLocation() {
      return 0;
    },
    enableVertexAttribArray() {},
    vertexAttribPointer() {},
    getUniformLocation() {
      return null;
    },
    isContextLost() {
      return lost;
    },
    viewport() {},
    uniform2f() {},
    uniform1f() {},
    uniform4f() {},
    uniform4fv() {},
    uniform1fv() {},
    uniform3f() {},
    clearColor() {},
    clear() {},
    drawArrays() {},
  };
  const canvas = {
    getContext() {
      if (fail === "context") return null;
      return g;
    },
  } as unknown as HTMLCanvasElement;
  return {
    canvas,
    allocated,
    deleted,
    lose() {
      lost = true;
    },
  };
}
describe("navigation GPU allocation and fallback contracts, not rendered appearance", () => {
  for (const failure of [
    "context",
    "compile",
    "link",
    "program",
    "buffer",
  ] as const) {
    test(`${failure} failure returns CSS-fallback signal and frees every allocated object`, () => {
      const f = fixture(failure);
      expect(createNavigationGL(f.canvas)).toBeNull();
      expect(f.deleted).toEqual(f.allocated);
    });
  }
  test("successful resources dispose once, and a lost context reports runtime fallback", () => {
    const f = fixture(),
      renderer = createNavigationGL(f.canvas)!;
    const original = Object.getOwnPropertyDescriptor(globalThis, "window");
    Object.defineProperty(globalThis, "window", {
      value: { devicePixelRatio: 4 },
      writable: true,
      configurable: true,
    });
    try {
      const s = makeNavigationState();
      navigationTarget(
        s,
        {
          width: 80,
          height: 42,
          left: 10,
          top: 6,
          navWidth: 400,
          navHeight: 54,
        },
        0,
      );
      expect(renderer.draw(s, true)).toBe(true);
      f.lose();
      expect(renderer.draw(s, true)).toBe(false);
      renderer.dispose();
      renderer.dispose();
      expect(f.deleted).toEqual(f.allocated);
    } finally {
      if (original === undefined) delete (globalThis as any).window;
      else Object.defineProperty(globalThis, "window", original);
    }
  });
});
