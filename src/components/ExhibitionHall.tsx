import { useEffect, useRef } from 'react'
import { startHallRenderer } from './hallRenderer.ts'

/**
 * The decorative backdrop: a doorway in a dark hall.
 * CSS owns the doorway's position and size; the renderer reads them from the element.
 */
export default function ExhibitionHall() {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const doorwayRef = useRef<HTMLDivElement>(null)

  useEffect(
    () => startHallRenderer(rootRef.current!, canvasRef.current!, doorwayRef.current!),
    [],
  )

  return (
    <div ref={rootRef} className="hall" aria-hidden="true">
      <div ref={doorwayRef} className="hall__doorway" />
      <canvas ref={canvasRef} className="hall__canvas" />
    </div>
  )
}
