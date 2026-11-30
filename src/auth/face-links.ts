import type { FaceExpression } from 'morphico'

/** What the face shows while a link is under the mouse: `data-face="smiling"`. */
export function faceFor(expression: FaceExpression) {
  return { 'data-face': expression }
}
