import type { CustomLayerInterface, CustomRenderMethodInput, Map as MapLibreMap } from 'maplibre-gl'
import { item, must } from '@/domain/assert'
import { mix } from '../style/color'
import { lineColours } from '../style/network'
import { PALETTE } from '../style/palettes'
import {
  createProgram,
  floatAttributes,
  isWebGL2,
  matrixAt,
  overlayState,
  rgb,
  type Rgb01,
} from './gl'
import { markSize } from './marks'
import type { RailScene, View } from './scene'
import { contourWidth } from './scale'

/**
 * Station symbols (shapes in marks.ts): every one is a stack of round-ended strokes, drawn with a
 * signed distance so edges stay crisp at any zoom. The buffer is rebuilt only when the zoom, the
 * focus, the hover or the selection change, never while panning.
 */

export const MARKS_LAYER = 'network-marks'

const LAYOUT: [string, number][] = [
  ['a_from', 2],
  ['a_to', 2],
  ['a_corner', 2],
  ['a_radius', 1],
  ['a_color', 4],
]
const STRIDE = LAYOUT.reduce((n, [, size]) => n + size, 0)
const CORNERS = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [-1, 1],
  [1, -1],
  [1, 1],
] as const

const VERTEX = `#version 300 es
precision highp float;
uniform mat4 u_matrix;
uniform float u_pixel;
in vec2 a_from;
in vec2 a_to;
in vec2 a_corner;
in float a_radius;
in vec4 a_color;
out vec2 v_px;
out float v_length;
out float v_radius;
out vec4 v_color;
void main() {
  vec2 d = a_to - a_from;
  float len = length(d);
  vec2 along = len > 0.0 ? d / len : vec2(1.0, 0.0);
  vec2 across = vec2(-along.y, along.x);
  float reach = a_radius + 1.5;
  float end = step(0.0, a_corner.y);
  vec2 p = mix(a_from, a_to, end) + (along * a_corner.y + across * a_corner.x) * reach * u_pixel;
  v_length = len / u_pixel;
  v_px = vec2(a_corner.x * reach, end * v_length + a_corner.y * reach);
  v_radius = a_radius;
  v_color = a_color;
  gl_Position = u_matrix * vec4(p, 0.0, 1.0);
}`

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 v_px;
in float v_length;
in float v_radius;
in vec4 v_color;
out vec4 fragColor;
void main() {
  float d = length(vec2(v_px.x, v_px.y - clamp(v_px.y, 0.0, v_length)));
  float a = clamp((v_radius - d) / max(fwidth(d), 1e-4) + 0.5, 0.0, 1.0) * v_color.a;
  fragColor = vec4(v_color.rgb * a, a);
}`

interface Point {
  x: number
  y: number
}

export class MarksLayer implements CustomLayerInterface {
  readonly id = MARKS_LAYER
  readonly type = 'custom' as const
  readonly renderingMode = '2d' as const

  private map: MapLibreMap | null = null
  private gl: WebGL2RenderingContext | null = null
  private program: WebGLProgram | null = null
  private matrix: WebGLUniformLocation | null = null
  private pixel: WebGLUniformLocation | null = null
  private vao: WebGLVertexArrayObject | null = null
  private buffer: WebGLBuffer | null = null
  private count = 0
  private builtFor = ''

  constructor(private readonly scene: RailScene) {}

  onAdd(map: MapLibreMap, gl: WebGLRenderingContext | WebGL2RenderingContext): void {
    this.map = map
    this.builtFor = ''
    if (!isWebGL2(gl)) return
    this.gl = gl
    const program = createProgram(gl, 'marks', VERTEX, FRAGMENT)
    this.program = program
    if (!program) return
    this.matrix = gl.getUniformLocation(program, 'u_matrix')
    this.pixel = gl.getUniformLocation(program, 'u_pixel')
    this.vao = gl.createVertexArray()
    gl.bindVertexArray(this.vao)
    this.buffer = must(gl.createBuffer(), 'buffer')
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    floatAttributes(gl, program, LAYOUT)
    gl.bindVertexArray(null)
  }

  onRemove(): void {
    const gl = this.gl
    if (gl) {
      if (this.buffer) gl.deleteBuffer(this.buffer)
      if (this.vao) gl.deleteVertexArray(this.vao)
      if (this.program) gl.deleteProgram(this.program)
    }
    this.buffer = null
    this.vao = null
    this.program = null
    this.gl = null
    this.map = null
  }

  private build(view: View): Float32Array {
    const { scene } = this
    const out: number[] = []
    const stroke = (a: Point, b: Point, radius: number, [r, g, bl]: Rgb01, alpha: number) => {
      for (const [u, v] of CORNERS) out.push(a.x, a.y, b.x, b.y, u, v, radius, r, g, bl, alpha)
    }
    const colours = new Map(scene.lines.map((l) => [l.id, lineColours(l)]))
    const edge = contourWidth(view.size)
    const { spacing } = view.size

    scene.shapes(view).forEach((shape, i) => {
      const id = shape.station
      const { inner, stroke: border, dot } = markSize(shape.kind, view.size)
      const outer = inner + border
      const all = (radius: number, color: Rgb01, alpha: number) => {
        for (const [a, b] of shape.spine) stroke(a, b, radius, color, alpha)
      }
      const ink = rgb(PALETTE.stationStroke)
      if (id === scene.selected) {
        all(outer + spacing * 0.95, ink, 1)
        all(outer + spacing * 0.95 - 1.5, rgb(PALETTE.laneHalo), 1)
      } else if (id === scene.hovered) {
        all(outer + spacing * 0.6, ink, 0.2)
      }
      const alpha = scene.appearance(item(scene.marks, i), view.zoom)
      if (alpha <= 0 || scene.isHidden(id)) return
      // Out of focus: paler, not transparent, or each stroke would show the one under it.
      const strength = scene.markStrength(id)
      const tone = (hex: string) => rgb(mix(PALETTE.ground, hex, strength))

      if (shape.kind === 'single') {
        const { line } = item(shape.dots, 0)
        const c = must(colours.get(line), line)
        all(outer, tone(c.contour), alpha)
        all(outer - edge, tone(c.fill), alpha)
        all(inner, tone(PALETTE.stationFill), alpha)
        return
      }
      // A hair of white around the capsule lifts it off the lines it crosses.
      all(outer + 1, tone(PALETTE.laneHalo), alpha * 0.85)
      all(outer, tone(PALETTE.stationStroke), alpha)
      all(inner, tone(PALETTE.stationFill), alpha)
      for (const d of shape.dots)
        stroke(d, d, dot, tone(must(colours.get(d.line), d.line).fill), alpha)
    })
    return Float32Array.from(out)
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput): void {
    const { gl, program, map, scene } = this
    if (!gl || !program || !map) return
    const view = scene.view(map.getZoom())
    if (!view || !scene.geometry) return
    const key = `${view.zoom}|${scene.revision}`
    if (key !== this.builtFor) {
      this.builtFor = key
      const data = this.build(view)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
      this.count = data.length / STRIDE
    }
    if (!this.count) return
    gl.useProgram(program)
    gl.uniformMatrix4fv(this.matrix, false, matrixAt(args, scene.geometry.origin))
    gl.uniform1f(this.pixel, view.pixel)
    overlayState(gl)
    gl.bindVertexArray(this.vao)
    gl.drawArrays(gl.TRIANGLES, 0, this.count)
    gl.bindVertexArray(null)
  }
}
