import type { CustomLayerInterface, CustomRenderMethodInput, Map as MapLibreMap } from 'maplibre-gl'
import { item, must } from '@/domain/assert'
import { lineColours } from '../style/network'
import { PALETTE } from '../style/palettes'
import { createProgram, floatAttributes, isWebGL2, matrixAt, overlayState, rgb } from './gl'
import type { PathLod } from './geometry'
import type { RailScene } from './scene'
import { contourWidth, lineWidth } from './scale'

/**
 * The railway lines, drawn as continuous ribbons. MapLibre's own line layers take one constant
 * offset per feature, which is what used to break the lines into steps wherever a lane shifted;
 * here the offset is a vertex attribute, so it varies smoothly along the line at any zoom.
 *
 * Geometry is uploaded once per level of detail; zooming only changes uniforms.
 */

export const LANES_LAYER = 'network-lanes'

const LAYOUT: [string, number][] = [
  ['a_pos', 2],
  ['a_normal', 2],
  ['a_lane', 1],
  ['a_shift', 2],
  ['a_gap', 2],
  ['a_side', 1],
  ['a_cap', 1],
  ['a_tunnel', 1],
]
export const LANE_STRIDE = LAYOUT.reduce((n, [, size]) => n + size, 0)

export interface LaneMesh {
  vertices: Float32Array
  indices: Uint32Array
  /** Index range of each line. */
  ranges: Map<string, { start: number; count: number }>
}

/** Triangles for every path: two vertices per point, plus one extra pair per end for round caps. */
export function laneMesh(paths: Iterable<PathLod>): LaneMesh {
  const vertices: number[] = []
  const indices: number[] = []
  const ranges: LaneMesh['ranges'] = new Map()
  let v = 0
  const sorted = [...paths].sort((a, b) => (a.line < b.line ? -1 : a.line > b.line ? 1 : 0))
  for (const p of sorted) {
    const start = indices.length
    const n = p.x.length
    for (let k = -1; k <= n; k++) {
      const i = Math.min(n - 1, Math.max(0, k))
      const cap = k < 0 ? -1 : k === n ? 1 : 0
      for (const side of [-1, 1]) {
        vertices.push(
          item(p.x, i),
          item(p.y, i),
          item(p.nx, i),
          item(p.ny, i),
          item(p.lane, i),
          item(p.beside[0].shift, i),
          item(p.beside[1].shift, i),
          item(p.beside[0].gap, i),
          item(p.beside[1].gap, i),
          side,
          cap,
          item(p.tunnel, i),
        )
      }
      if (k >= 0) indices.push(v - 2, v - 1, v, v - 1, v + 1, v)
      v += 2
    }
    const range = ranges.get(p.line)
    if (range) range.count += indices.length - start
    else ranges.set(p.line, { start, count: indices.length - start })
  }
  return { vertices: Float32Array.from(vertices), indices: Uint32Array.from(indices), ranges }
}

const VERTEX = `#version 300 es
precision highp float;
uniform mat4 u_matrix;
uniform float u_spacing;
uniform float u_spacingMeters;
uniform float u_pixel;
uniform float u_half;
in vec2 a_pos;
in vec2 a_normal;
in float a_lane;
in vec2 a_shift;
in vec2 a_gap;
in float a_side;
in float a_cap;
in float a_tunnel;
out vec2 v_px;
out float v_tunnel;
void main() {
  // Neighbouring tracks only move apart by what they lack to fit side by side at this zoom.
  float offset = a_lane + dot(a_shift, clamp(1.0 - a_gap / u_spacingMeters, 0.0, 1.0));
  float reach = u_half + 1.0;
  vec2 along = vec2(a_normal.y, -a_normal.x);
  v_px = vec2(a_side, a_cap) * reach;
  v_tunnel = a_tunnel;
  vec2 p = a_pos + a_normal * (offset * u_spacing + v_px.x * u_pixel) + along * v_px.y * u_pixel;
  gl_Position = u_matrix * vec4(p, 0.0, 1.0);
}`

const FRAGMENT = `#version 300 es
precision highp float;
uniform float u_half;
uniform vec4 u_color;
uniform float u_tunnelOnly;
in vec2 v_px;
in float v_tunnel;
out vec4 fragColor;
void main() {
  float d = length(v_px);
  float a = clamp((u_half - d) / max(fwidth(d), 1e-4) + 0.5, 0.0, 1.0) * u_color.a;
  a *= mix(1.0, v_tunnel, u_tunnelOnly);
  fragColor = vec4(u_color.rgb * a, a);
}`

const UNIFORMS = [
  'u_matrix',
  'u_spacing',
  'u_spacingMeters',
  'u_pixel',
  'u_half',
  'u_color',
  'u_tunnelOnly',
] as const

/** Underground: a thin light thread inside the line, from the zoom where it can be read. */
const TUNNEL = { from: 13, full: 14.2, width: 0.26, opacity: 0.42 }

interface Uploaded {
  vao: WebGLVertexArrayObject
  buffers: WebGLBuffer[]
  ranges: LaneMesh['ranges']
}

export class LanesLayer implements CustomLayerInterface {
  readonly id = LANES_LAYER
  readonly type = 'custom' as const
  readonly renderingMode = '2d' as const

  private map: MapLibreMap | null = null
  private gl: WebGL2RenderingContext | null = null
  private program: WebGLProgram | null = null
  private uniforms = {} as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>
  private readonly uploads = new Map<number, Uploaded>()
  private uploadedFor: unknown = null

  constructor(private readonly scene: RailScene) {}

  onAdd(map: MapLibreMap, gl: WebGLRenderingContext | WebGL2RenderingContext): void {
    this.map = map
    this.uploads.clear()
    if (!isWebGL2(gl)) return
    this.gl = gl
    this.program = createProgram(gl, 'lanes', VERTEX, FRAGMENT)
    if (!this.program) return
    for (const name of UNIFORMS) this.uniforms[name] = gl.getUniformLocation(this.program, name)
  }

  onRemove(): void {
    this.release()
    if (this.program) this.gl?.deleteProgram(this.program)
    this.program = null
    this.gl = null
    this.map = null
  }

  private release(): void {
    for (const { vao, buffers } of this.uploads.values()) {
      for (const b of buffers) this.gl?.deleteBuffer(b)
      this.gl?.deleteVertexArray(vao)
    }
    this.uploads.clear()
  }

  private upload(
    gl: WebGL2RenderingContext,
    program: WebGLProgram,
    level: number,
    paths: Iterable<PathLod>,
  ): Uploaded {
    const mesh = laneMesh(paths)
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    const vbo = must(gl.createBuffer(), 'buffer')
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW)
    floatAttributes(gl, program, LAYOUT)
    const ibo = must(gl.createBuffer(), 'buffer')
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW)
    const uploaded = { vao, buffers: [vbo, ibo], ranges: mesh.ranges }
    this.uploads.set(level, uploaded)
    return uploaded
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput): void {
    const { gl, program, map, scene } = this
    if (!gl || !program || !map) return
    if (scene.tick(performance.now())) map.triggerRepaint()
    const view = scene.view(map.getZoom())
    if (!view || !scene.geometry) return
    if (this.uploadedFor !== scene.geometry) {
      this.release()
      this.uploadedFor = scene.geometry
    }
    const { vao, ranges } =
      this.uploads.get(view.level) ?? this.upload(gl, program, view.level, view.paths.values())

    const u = this.uniforms
    gl.useProgram(program)
    gl.uniformMatrix4fv(u.u_matrix, false, matrixAt(args, scene.geometry.origin))
    gl.uniform1f(u.u_spacing, view.scale.spacingWorld)
    gl.uniform1f(u.u_spacingMeters, view.scale.spacingMeters)
    gl.uniform1f(u.u_pixel, view.pixel)
    overlayState(gl)
    gl.bindVertexArray(vao)

    const draw = (line: string, width: number, color: string, opacity: number, tunnel = 0) => {
      const range = ranges.get(line)
      if (!range) return
      const [r, g, b] = rgb(color)
      gl.uniform1f(u.u_half, width / 2)
      gl.uniform4f(u.u_color, r, g, b, opacity * scene.laneStrength(line))
      gl.uniform1f(u.u_tunnelOnly, tunnel)
      gl.drawElements(gl.TRIANGLES, range.count, gl.UNSIGNED_INT, range.start * 4)
    }
    const { size, zoom } = view
    const edge = contourWidth(size)
    const thread =
      TUNNEL.opacity * Math.min(1, Math.max(0, (zoom - TUNNEL.from) / (TUNNEL.full - TUNNEL.from)))
    // Every casing first, so a line never cuts into its neighbour. Then L10 to L1: lower numbers
    // end up on top where lines cross, and a line in focus over the dimmed ones.
    for (const l of scene.lines)
      draw(l.id, lineWidth(size, l.mode) + 2 * size.halo, PALETTE.laneHalo, 1)
    const order = [...scene.lines]
      .reverse()
      .sort((a, b) => scene.laneStrength(a.id) - scene.laneStrength(b.id))
    for (const l of order) {
      const width = lineWidth(size, l.mode)
      const colours = lineColours(l)
      draw(l.id, width, colours.contour, 1)
      draw(l.id, width - 2 * edge, colours.fill, 1)
      if (thread > 0) draw(l.id, width * TUNNEL.width, PALETTE.laneHalo, thread, 1)
    }
    gl.bindVertexArray(null)
  }
}
