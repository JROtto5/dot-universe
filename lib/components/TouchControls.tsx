'use client'

import { useEffect, useRef, useState } from 'react'
import {
  touchInput,
  resetTouchSticks,
  isTouchDevice,
  sendTouchAction,
  type TouchBlockState,
} from '../game/touchInput'

/** Stick travel in CSS px: a full push is this far from where the thumb landed. */
const STICK_RADIUS = 52
const DEAD_ZONE = 0.18

type StickView = { baseX: number; baseY: number; knobX: number; knobY: number } | null

/**
 * Twin-stick touch controls for DotSlayer.
 * Left half (lower part of the screen): a floating move stick that appears under the thumb.
 * Right half: a floating aim stick. Holding it fires; a still thumb fires at the nearest enemy.
 * Buttons: dash and reload by the right thumb; shop, skills, bag and pause along the top edge.
 */
/** Mounted for the whole /slayer page so the game knows touch play is on before the first run frame. */
export default function TouchControls({ visible }: { visible: boolean }) {
  const [enabled, setEnabled] = useState(false)
  const [block, setBlock] = useState<TouchBlockState>('play')
  const [moveView, setMoveView] = useState<StickView>(null)
  const [aimView, setAimView] = useState<StickView>(null)
  const movePointer = useRef<number | null>(null)
  const aimPointer = useRef<number | null>(null)

  useEffect(() => {
    if (!isTouchDevice()) return
    setEnabled(true)
    touchInput.active = true
    const onGameEvent = (e: Event) => {
      const { type, data } = (e as CustomEvent).detail || {}
      if (type === 'touchBlock') setBlock(data as TouchBlockState)
    }
    window.addEventListener('gameEvent', onGameEvent)
    return () => {
      window.removeEventListener('gameEvent', onGameEvent)
      touchInput.active = false
      resetTouchSticks()
    }
  }, [])

  // Any menu or modal on top of the run: let go of both sticks so the player stops.
  useEffect(() => {
    if (block !== 'play') {
      movePointer.current = null
      aimPointer.current = null
      resetTouchSticks()
      setMoveView(null)
      setAimView(null)
    }
  }, [block])

  if (!enabled || !visible) return null

  const stickValue = (view: NonNullable<StickView>) => {
    const dx = view.knobX - view.baseX
    const dy = view.knobY - view.baseY
    const mag = Math.hypot(dx, dy) / STICK_RADIUS
    if (mag < DEAD_ZONE) return { x: 0, y: 0 }
    const k = Math.min(1, mag) / (mag || 1)
    return { x: (dx / STICK_RADIUS) * k, y: (dy / STICK_RADIUS) * k }
  }

  const clampKnob = (baseX: number, baseY: number, x: number, y: number) => {
    const dx = x - baseX
    const dy = y - baseY
    const d = Math.hypot(dx, dy)
    if (d <= STICK_RADIUS) return { knobX: x, knobY: y }
    return { knobX: baseX + (dx / d) * STICK_RADIUS, knobY: baseY + (dy / d) * STICK_RADIUS }
  }

  const zoneHandlers = (side: 'move' | 'aim') => {
    const ref = side === 'move' ? movePointer : aimPointer
    const setView = side === 'move' ? setMoveView : setAimView
    const apply = (view: NonNullable<StickView>) => {
      const v = stickValue(view)
      if (side === 'move') {
        touchInput.moveX = v.x
        touchInput.moveY = v.y
      } else {
        touchInput.aiming = true
        touchInput.aimX = v.x
        touchInput.aimY = v.y
      }
    }
    return {
      onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
        if (ref.current !== null) return
        ref.current = e.pointerId
        e.currentTarget.setPointerCapture(e.pointerId)
        const view = { baseX: e.clientX, baseY: e.clientY, knobX: e.clientX, knobY: e.clientY }
        setView(view)
        apply(view)
      },
      onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
        if (ref.current !== e.pointerId) return
        setView(prev => {
          if (!prev) return prev
          const next = { ...prev, ...clampKnob(prev.baseX, prev.baseY, e.clientX, e.clientY) }
          apply(next)
          return next
        })
      },
      onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
        if (ref.current !== e.pointerId) return
        ref.current = null
        setView(null)
        if (side === 'move') {
          touchInput.moveX = 0
          touchInput.moveY = 0
        } else {
          touchInput.aiming = false
          touchInput.aimX = 0
          touchInput.aimY = 0
        }
      },
    }
  }

  const moveHandlers = zoneHandlers('move')
  const aimHandlers = zoneHandlers('aim')

  const tap = (action: Parameters<typeof sendTouchAction>[0]) => (e: React.PointerEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try { navigator.vibrate(12) } catch { /* not supported */ }
    }
    sendTouchAction(action)
  }

  const renderStick = (view: StickView, label: string, idleSide: 'left' | 'right') => {
    if (!view) {
      return (
        <div className={`tc-stick tc-stick-idle tc-idle-${idleSide}`} aria-hidden="true">
          <div className="tc-knob" />
          <span className="tc-label">{label}</span>
        </div>
      )
    }
    return (
      <div
        className="tc-stick"
        aria-hidden="true"
        style={{ left: view.baseX - STICK_RADIUS - 8, top: view.baseY - STICK_RADIUS - 8, position: 'fixed' }}
      >
        <div
          className="tc-knob"
          style={{ transform: `translate(${view.knobX - view.baseX}px, ${view.knobY - view.baseY}px)` }}
        />
      </div>
    )
  }

  if (block === 'over') return null

  if (block === 'ui' || block === 'modal') {
    // Menus are tapped directly on the canvas; only offer a way back out of the ones Esc closes.
    return block === 'ui' ? (
      <div id="touch-controls">
        <div className="tc-top">
          <button className="tc-btn tc-small" onPointerDown={tap('close')} aria-label="Close menu">✕</button>
        </div>
      </div>
    ) : null
  }

  return (
    <div id="touch-controls">
      <div className="tc-zone tc-zone-move" {...moveHandlers} onPointerCancel={moveHandlers.onPointerUp}>
        {renderStick(moveView, 'MOVE', 'left')}
      </div>
      <div className="tc-zone tc-zone-aim" {...aimHandlers} onPointerCancel={aimHandlers.onPointerUp}>
        {renderStick(aimView, 'AIM · FIRE', 'right')}
      </div>
      <div className="tc-actions">
        <button className="tc-btn tc-dash" onPointerDown={tap('dash')} aria-label="Dash">DASH</button>
        <button className="tc-btn tc-reload" onPointerDown={tap('reload')} aria-label="Reload">⟳</button>
      </div>
      <div className="tc-top">
        <button className="tc-btn tc-small" onPointerDown={tap('shop')} aria-label="Shop">🛒</button>
        <button className="tc-btn tc-small" onPointerDown={tap('skills')} aria-label="Skill tree">⚡</button>
        <button className="tc-btn tc-small" onPointerDown={tap('bag')} aria-label="Inventory">🎒</button>
        <button className="tc-btn tc-small" onPointerDown={tap('pause')} aria-label="Pause">❚❚</button>
      </div>
    </div>
  )
}
