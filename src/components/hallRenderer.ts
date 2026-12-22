import { fragmentShader, vertexShader } from './exhibitionHall.glsl.ts'

/** Upper bound on shaded pixels per frame, to stay light on large and dense screens. */
const PIXEL_BUDGET = 2_000_000
const FRAME_MS = 1000 / 30

/**
 * Renders the hall into `canvas`, placing the opening exactly over `doorway`.
 * Marks `root` with `data-lit` once a frame is on screen; until then (or if WebGL2 is
 * unavailable) the CSS doorway stays visible. Returns a cleanup function.
 */
export function startHallRenderer(
  root: HTMLElement,
  canvas: HTMLCanvasElement,
  doorway: HTMLElement,
): () => void {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    powerPreference: 'low-power',
    // Without a real GPU the shader would stall the page; keep the CSS doorway instead.
    failIfMajorPerformanceCaveat: true,
  })
  if (!gl) return () => {}

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 }
  let program: WebGLProgram | null = null
  let uniforms: Record<'resolution' | 'door' | 'pointer' | 'time', WebGLUniformLocation | null>
  let frame = 0
  let last = 0

  function compile(): boolean {
    if (!gl) return false
    program = gl.createProgram()
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertexShader],
      [gl.FRAGMENT_SHADER, fragmentShader],
    ] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('REALMS: hall shader failed to build.', gl.getProgramInfoLog(program))
      return false
    }
    gl.useProgram(program)
    uniforms = {
      resolution: gl.getUniformLocation(program, 'uResolution'),
      door: gl.getUniformLocation(program, 'uDoor'),
      pointer: gl.getUniformLocation(program, 'uPointer'),
      time: gl.getUniformLocation(program, 'uTime'),
    }
    return true
  }

  function layout() {
    if (!gl) return
    const bounds = canvas.getBoundingClientRect()
    const door = doorway.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    const scale = Math.min(
      window.devicePixelRatio,
      1.5,
      Math.sqrt(PIXEL_BUDGET / (bounds.width * bounds.height)),
    )
    canvas.width = Math.round(bounds.width * scale)
    canvas.height = Math.round(bounds.height * scale)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform2f(uniforms.resolution, canvas.width, canvas.height)
    gl.uniform2f(uniforms.door, (bounds.bottom - door.bottom) * scale, door.height * scale)
  }

  function draw(seconds: number) {
    // A lost context ignores draw calls, so it must not claim to be lit.
    if (!gl || gl.isContextLost()) return
    gl.uniform2f(uniforms.pointer, pointer.x, pointer.y)
    gl.uniform1f(uniforms.time, seconds)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    root.dataset.lit = 'true'
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick)
    if (now - last < FRAME_MS - 2) return
    last = now
    pointer.x += (pointer.targetX - pointer.x) * 0.06
    pointer.y += (pointer.targetY - pointer.y) * 0.06
    draw(now / 1000)
  }

  function start() {
    cancelAnimationFrame(frame)
    layout()
    if (reducedMotion.matches) {
      // One still frame: no breathing, drift or parallax.
      pointer.x = pointer.y = pointer.targetX = pointer.targetY = 0
      draw(0)
    } else {
      frame = requestAnimationFrame(tick)
    }
  }

  function onResize() {
    layout()
    draw(reducedMotion.matches ? 0 : performance.now() / 1000)
  }

  function onPointerMove(event: PointerEvent) {
    if (event.pointerType === 'touch' || reducedMotion.matches) return
    pointer.targetX = (event.clientX / window.innerWidth) * 2 - 1
    pointer.targetY = 1 - (event.clientY / window.innerHeight) * 2
  }

  function onContextLost(event: Event) {
    event.preventDefault()
    cancelAnimationFrame(frame)
    delete root.dataset.lit
  }

  function onContextRestored() {
    if (compile()) start()
  }

  if (!compile()) return () => {}
  start()

  const resizeObserver = new ResizeObserver(onResize)
  resizeObserver.observe(canvas)
  resizeObserver.observe(doorway)
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  reducedMotion.addEventListener('change', start)
  canvas.addEventListener('webglcontextlost', onContextLost)
  canvas.addEventListener('webglcontextrestored', onContextRestored)

  return () => {
    cancelAnimationFrame(frame)
    resizeObserver.disconnect()
    window.removeEventListener('pointermove', onPointerMove)
    reducedMotion.removeEventListener('change', start)
    canvas.removeEventListener('webglcontextlost', onContextLost)
    canvas.removeEventListener('webglcontextrestored', onContextRestored)
    gl.deleteProgram(program)
    delete root.dataset.lit
  }
}
