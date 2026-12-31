/**
 * Touch controls for DotSlayer on phones and tablets.
 *
 * The on-screen sticks live in a React overlay (lib/components/TouchControls.tsx) so
 * they stay crisp and unaffected by the Phaser camera zoom. The overlay writes the
 * stick state here every pointer move; GameSceneV3 reads it once per frame.
 * One-shot buttons (dash, reload, shop...) are sent as a 'dotTouchAction' window event.
 */

export type TouchAction = 'dash' | 'reload' | 'shop' | 'skills' | 'bag' | 'pause' | 'close'

/** What the game is showing, so the overlay knows whether the sticks should take touches. */
export type TouchBlockState = 'play' | 'ui' | 'modal' | 'over'

export const touchInput = {
  /** True while the overlay is mounted on a touch device. */
  active: false,
  /** Left stick, each axis -1..1 (already dead-zoned). */
  moveX: 0,
  moveY: 0,
  /** True while a thumb is on the right (aim / fire) stick. */
  aiming: false,
  /** Right stick direction, -1..1. Near zero means "fire at the nearest enemy". */
  aimX: 0,
  aimY: 0,
}

export function resetTouchSticks() {
  touchInput.moveX = 0
  touchInput.moveY = 0
  touchInput.aiming = false
  touchInput.aimX = 0
  touchInput.aimY = 0
}

/** Phones and tablets: a coarse primary pointer. Desktop with a mouse keeps mouse + keyboard only. */
export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.matchMedia('(pointer: coarse)').matches
  } catch {
    return false
  }
}

export function sendTouchAction(action: TouchAction) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('dotTouchAction', { detail: { action } }))
}
