import type { CustomRenderMethodInput } from 'maplibre-gl'
import { item, must } from '@/domain/assert'

/** The few WebGL helpers shared by the map's custom layers. */

export type Rgb01 = [number, number, number]

export function rgb(hex: string): Rgb01 {
  const n = parseInt(hex.replace('#', ''), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

export function isWebGL2(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
): gl is WebGL2RenderingContext {
  return typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext
}

/** Compiles and links a program; null (with a warning) if the driver rejects it. */
export function createProgram(
  gl: WebGL2RenderingContext,
  name: string,
  vertex: string,
  fragment: string,
): WebGLProgram | null {
  const compile = (type: number, source: string) => {
    const shader = must(gl.createShader(type), 'shader')
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    return shader
  }
  const program = gl.createProgram()
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex))
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment))
  gl.linkProgram(program)
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program
  console.warn(`[${name}]`, gl.getProgramInfoLog(program))
  return null
}

/** Declares interleaved float attributes on the bound buffer. */
export function floatAttributes(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  layout: [name: string, size: number][],
): void {
  const stride = layout.reduce((n, [, size]) => n + size, 0)
  let offset = 0
  for (const [name, size] of layout) {
    const location = gl.getAttribLocation(program, name)
    if (location >= 0) {
      gl.enableVertexAttribArray(location)
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride * 4, offset * 4)
    }
    offset += size
  }
}

/** Main matrix moved to a local origin in float64, so float32 vertices stay precise up close. */
export function matrixAt(args: CustomRenderMethodInput, [ox, oy]: [number, number]): Float32Array {
  const m = args.defaultProjectionData.mainMatrix as ArrayLike<number>
  const matrix = new Float32Array(16)
  for (let i = 0; i < 16; i++) matrix[i] = item(m, i)
  for (let r = 0; r < 4; r++)
    matrix[12 + r] = item(m, r) * ox + item(m, 4 + r) * oy + item(m, 12 + r)
  return matrix
}

/** Premultiplied alpha over the map, no depth: the network is drawn above the city. */
export function overlayState(gl: WebGL2RenderingContext): void {
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.disable(gl.DEPTH_TEST)
  gl.disable(gl.STENCIL_TEST)
  gl.disable(gl.CULL_FACE)
}
