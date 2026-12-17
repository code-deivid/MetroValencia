import type { CustomLayerInterface, CustomRenderMethodInput, Map as MapLibreMap } from 'maplibre-gl'
import { toMercator } from './mercator'
import { createProgram, floatAttributes, isWebGL2, matrixAt, overlayState, rgb } from './rail/gl'
import { laneSizeAt } from './rail/scale'
import { ROUTE_WIDTH, walkWidth } from './style/focus'
import { item, must } from '@/domain/assert'

/**
 * Direction chevrons over an itinerary: a small WebGL layer that draws, inside each ride's
 * line, a row of «›» marks flowing in the direction of travel along the real geometry.
 *
 * - The geometry is built once per itinerary (a ribbon per ride, its cumulative distance per
 *   vertex); per frame only two uniforms change (zoom scale and phase). No DOM, no rebuilds.
 * - It animates only while an itinerary is drawn, the page is visible and motion is allowed;
 *   with reduced motion the chevrons stay still. The loop is capped at 30 fps.
 * - The marks mean direction, not trains: they are evenly spaced and never stop at stations.
 * - A walk between stations is drawn here too, whole: neutral dashes, thinner than any line, that
 *   advance at less than half the speed. No chevrons and no line colour: it is not a ride.
 */

export const CHEVRON_LAYER = 'route-chevrons'

export interface ChevronLeg {
  /** Path in travel order (lon, lat). */
  coordinates: [number, number][]
  /** Colour of the marks: the line's plate text colour, legible on its fill. */
  ink: string
  kind?: 'ride' | 'walk'
}

/** Pixels per second the marks travel: calm enough to read as direction, not as speed. */
const SPEED = 24
/** A walk goes slower than a train, and it shows. */
const WALK_SPEED = 10
const FRAME_MS = 1000 / 30

export interface ChevronGeometry {
  /** Mercator origin the positions are relative to (keeps float32 precise at street zoom). */
  origin: [number, number]
  /** Per vertex: x, y (relative), nx, ny (unit normal × miter), side (±1), distance, r, g, b, walk (0/1). */
  vertices: Float32Array
  indices: Uint32Array
}

export const STRIDE = 10

/**
 * Ribbons for the legs. Distance runs on across legs, so the flow continues through transfers;
 * each leg keeps its own ribbon (and colour), never joined to the next one.
 */
export function chevronGeometry(legs: ChevronLeg[]): ChevronGeometry | null {
  const paths = legs
    .map((leg) => ({
      points: leg.coordinates.map(toMercator),
      colour: rgb(leg.ink),
      walk: leg.kind === 'walk' ? 1 : 0,
    }))
    .filter((p) => p.points.length >= 2)
  if (!paths.length) return null
  const origin = item(item(paths, 0).points, 0)
  const vertexCount = paths.reduce((n, p) => n + p.points.length * 2, 0)
  const vertices = new Float32Array(vertexCount * STRIDE)
  const indices: number[] = []
  let v = 0
  let distance = 0

  for (const { points, colour, walk } of paths) {
    const base = v
    for (let i = 0; i < points.length; i++) {
      const p = item(points, i)
      if (i > 0) {
        const q = item(points, i - 1)
        distance += Math.hypot(p[0] - q[0], p[1] - q[1])
      }
      const normal = (a: [number, number], b: [number, number]): [number, number] => {
        const dx = b[0] - a[0]
        const dy = b[1] - a[1]
        const len = Math.hypot(dx, dy) || 1
        return [-dy / len, dx / len]
      }
      const before = i > 0 ? normal(item(points, i - 1), p) : null
      const after = i < points.length - 1 ? normal(p, item(points, i + 1)) : null
      let n = before ?? must(after)
      let miter = 1
      if (before && after) {
        const sx = before[0] + after[0]
        const sy = before[1] + after[1]
        const len = Math.hypot(sx, sy)
        if (len > 1e-6) {
          n = [sx / len, sy / len]
          miter = Math.min(2, 1 / Math.max(0.5, n[0] * before[0] + n[1] * before[1]))
        }
      }
      for (const side of [1, -1]) {
        const o = v * STRIDE
        vertices[o] = p[0] - origin[0]
        vertices[o + 1] = p[1] - origin[1]
        vertices[o + 2] = n[0] * miter
        vertices[o + 3] = n[1] * miter
        vertices[o + 4] = side
        vertices[o + 5] = distance
        vertices[o + 6] = colour[0]
        vertices[o + 7] = colour[1]
        vertices[o + 8] = colour[2]
        vertices[o + 9] = walk
        v++
      }
      if (i > 0) {
        const a = base + (i - 1) * 2
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }
  }
  return { origin, vertices, indices: Uint32Array.from(indices) }
}

/** Width in pixels of the itinerary's coloured core at a zoom (as in the route-line layer). */
export function routeCoreWidth(zoom: number): number {
  return laneSizeAt(zoom).width * ROUTE_WIDTH * 0.78
}

const VERTEX = `#version 300 es
precision highp float;
uniform mat4 u_matrix;
uniform vec2 u_viewport;
uniform float u_half;
in vec2 a_pos;
in vec2 a_normal;
in float a_side;
in float a_dist;
in vec3 a_color;
in float a_walk;
uniform float u_walk_half;
out float v_walk;
out float v_side;
out float v_dist;
out vec3 v_color;
void main() {
  vec4 c = u_matrix * vec4(a_pos, 0.0, 1.0);
  vec4 d = u_matrix * vec4(a_normal, 0.0, 0.0);
  // Screen direction of the normal (derivative of the perspective division), in pixels.
  vec2 s = (d.xy * c.w - c.xy * d.w) * u_viewport;
  float miter = length(a_normal);
  vec2 dir = length(s) > 0.0 ? normalize(s) : vec2(0.0);
  vec2 offset = dir * a_side * mix(u_half, u_walk_half, a_walk) * miter / u_viewport;
  gl_Position = vec4(c.xy + offset * c.w, c.z, c.w);
  v_side = a_side;
  v_dist = a_dist;
  v_color = a_color;
  v_walk = a_walk;
}`

const FRAGMENT = `#version 300 es
precision highp float;
uniform float u_scale;
uniform float u_phase;
uniform float u_half;
uniform float u_spacing;
uniform float u_opacity;
uniform float u_walk_half;
uniform float u_walk_phase;
uniform float u_dash;
in float v_walk;
in float v_side;
in float v_dist;
in vec3 v_color;
out vec4 fragColor;
void main() {
  if (v_walk > 0.5) {
    // Dashes with round ends: distance to a segment as long as 0.55 of the period.
    float along = mod(v_dist * u_scale - u_walk_phase, u_dash) - u_dash * 0.5;
    float r = u_walk_half - 1.0;
    float reach = max(0.0, u_dash * 0.275 - r);
    float d = length(vec2(max(0.0, abs(along) - reach), v_side * u_walk_half)) - r;
    fragColor = vec4(v_color, 1.0) * (1.0 - smoothstep(-0.5, 0.5, d));
    return;
  }
  float across = abs(v_side) * u_half;
  // «›»: the centre is ahead of the edges, so the mark points the way of travel.
  float u = v_dist * u_scale - u_phase + across * 0.9;
  float m = mod(u, u_spacing);
  float stroke = max(1.6, u_half * 0.62);
  float a = smoothstep(0.0, 0.9, m) * (1.0 - smoothstep(stroke - 0.9, stroke, m));
  a *= 1.0 - smoothstep(0.62, 0.86, abs(v_side));
  fragColor = vec4(v_color, 1.0) * a * u_opacity;
}`

/** The custom layer itself. One instance per engine; re-added after a full style reload. */
export class ChevronLayer implements CustomLayerInterface {
  readonly id = CHEVRON_LAYER
  readonly type = 'custom' as const
  readonly renderingMode = '2d' as const

  private map: MapLibreMap | null = null
  private gl: WebGL2RenderingContext | null = null
  private program: WebGLProgram | null = null
  private vao: WebGLVertexArrayObject | null = null
  private buffers: WebGLBuffer[] = []
  private uniforms: Record<string, WebGLUniformLocation | null> = {}
  private geometry: ChevronGeometry | null = null
  private count = 0
  private dirty = false
  private still = false
  private timer: ReturnType<typeof setTimeout> | undefined
  private readonly start = performance.now()
  /** Frames drawn while animating: read by the performance checks. */
  frames = 0

  setLegs(legs: ChevronLeg[] | null): void {
    this.geometry = legs?.length ? chevronGeometry(legs) : null
    this.dirty = true
    this.map?.triggerRepaint()
  }

  /** Reduced motion: the chevrons stay where they are. */
  setStill(still: boolean): void {
    this.still = still
    this.map?.triggerRepaint()
  }

  get animating(): boolean {
    return !!this.geometry && !this.still && document.visibilityState === 'visible'
  }

  onAdd(map: MapLibreMap, gl: WebGLRenderingContext | WebGL2RenderingContext): void {
    this.map = map
    if (!isWebGL2(gl)) return
    this.gl = gl
    const program = createProgram(gl, 'chevrons', VERTEX, FRAGMENT)
    if (!program) return
    this.program = program
    for (const name of [
      'u_matrix',
      'u_viewport',
      'u_half',
      'u_scale',
      'u_phase',
      'u_spacing',
      'u_opacity',
      'u_walk_half',
      'u_walk_phase',
      'u_dash',
    ])
      this.uniforms[name] = gl.getUniformLocation(program, name)
    this.dirty = true
  }

  onRemove(): void {
    clearTimeout(this.timer)
    const gl = this.gl
    if (gl) {
      for (const b of this.buffers) gl.deleteBuffer(b)
      if (this.vao) gl.deleteVertexArray(this.vao)
      if (this.program) gl.deleteProgram(this.program)
    }
    this.buffers = []
    this.vao = null
    this.program = null
    this.gl = null
    this.map = null
  }

  private upload(gl: WebGL2RenderingContext, program: WebGLProgram): void {
    this.dirty = false
    for (const b of this.buffers) gl.deleteBuffer(b)
    if (this.vao) gl.deleteVertexArray(this.vao)
    this.buffers = []
    this.vao = null
    this.count = 0
    const g = this.geometry
    if (!g) return
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    const vbo = must(gl.createBuffer(), 'buffer')
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
    gl.bufferData(gl.ARRAY_BUFFER, g.vertices, gl.STATIC_DRAW)
    floatAttributes(gl, program, [
      ['a_pos', 2],
      ['a_normal', 2],
      ['a_side', 1],
      ['a_dist', 1],
      ['a_color', 3],
      ['a_walk', 1],
    ])
    const ibo = must(gl.createBuffer(), 'buffer')
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.indices, gl.STATIC_DRAW)
    gl.bindVertexArray(null)
    this.buffers = [vbo, ibo]
    this.vao = vao
    this.count = g.indices.length
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput): void {
    const gl = this.gl
    const program = this.program
    const map = this.map
    if (!gl || !program || !map) return
    if (this.dirty) this.upload(gl, program)
    const g = this.geometry
    if (!g || !this.vao || !this.count) return

    const zoom = map.getZoom()
    const core = routeCoreWidth(zoom)
    const half = core * 0.5
    const spacing = Math.max(16, core * 3.4)
    const scale = 512 * 2 ** zoom
    const seconds = this.still ? 0 : (performance.now() - this.start) / 1000
    const phase = (seconds * SPEED) % spacing
    // One pixel more than the dash on each side: room for its soft edge.
    const walkHalf = walkWidth(laneSizeAt(zoom)) * 0.5 + 1
    const dash = Math.max(9, walkHalf * 4.6)

    const canvas = map.getCanvas()
    gl.useProgram(program)
    gl.uniformMatrix4fv(this.uniforms.u_matrix ?? null, false, matrixAt(args, g.origin))
    gl.uniform2f(this.uniforms.u_viewport ?? null, canvas.clientWidth / 2, canvas.clientHeight / 2)
    gl.uniform1f(this.uniforms.u_half ?? null, half)
    gl.uniform1f(this.uniforms.u_scale ?? null, scale)
    gl.uniform1f(this.uniforms.u_phase ?? null, phase)
    gl.uniform1f(this.uniforms.u_spacing ?? null, spacing)
    gl.uniform1f(this.uniforms.u_opacity ?? null, 0.92)
    gl.uniform1f(this.uniforms.u_walk_half ?? null, walkHalf)
    gl.uniform1f(this.uniforms.u_dash ?? null, dash)
    gl.uniform1f(this.uniforms.u_walk_phase ?? null, (seconds * WALK_SPEED) % dash)
    overlayState(gl)
    gl.bindVertexArray(this.vao)
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0)
    gl.bindVertexArray(null)

    if (this.animating) {
      this.frames++
      clearTimeout(this.timer)
      this.timer = setTimeout(() => this.map?.triggerRepaint(), FRAME_MS)
    }
  }
}
