/* The measured Milky Way and the real face of the moon. */

import type { Gl } from '../picture/gl.ts'
import milkyAt from '../stars/data/milky-way.webp?url'
import moonAt from '../stars/data/moon.webp?url'

/**
 * A picture that is plain until it has come in, as light as `first`, 0 to 255. `most` makes it smaller for devices with
 * little memory, and it is handed to the graphics card `after` something else.
 */
export function picture(gl: Gl, url: string, { around = false, most = 4096, first = 0, after }: { around?: boolean; most?: number; first?: number; after?: Promise<void> } = {}): WebGLTexture {
  const texture = gl.createTexture()
  const quietly = (act: () => void) => {
    // Others keep their own pictures bound from frame to frame, so put back what was here.
    const [unit, before] = [gl.getParameter(gl.ACTIVE_TEXTURE) as number, gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null]
    gl.bindTexture(gl.TEXTURE_2D, texture)
    act()
    gl.activeTexture(unit)
    gl.bindTexture(gl.TEXTURE_2D, before)
  }
  quietly(() => {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([first, first, first, 255]))
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, around ? gl.REPEAT : gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  })
  fetch(url).then((answer) => answer.blob()).then(createImageBitmap).then(async (whole) => {
    // Worked out off to the side, so that the page does not stand still for it.
    const image = whole.width > most ? await createImageBitmap(whole, { resizeWidth: most, resizeHeight: Math.round((whole.height * most) / whole.width), resizeQuality: 'medium' }) : whole
    await after
    quietly(() => {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image)
      gl.generateMipmap(gl.TEXTURE_2D)
    })
    image.close()
  }).catch(() => undefined)
  return texture
}

export interface Maps {
  milky: WebGLTexture
  moon: WebGLTexture
}
export const loadMaps = (gl: Gl, most: number, after: Promise<void>): Maps => ({ milky: picture(gl, milkyAt, { around: true, most, after }), moon: picture(gl, moonAt, { first: 150, after }) })
