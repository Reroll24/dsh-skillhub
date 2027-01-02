/**
 * Keep a fixed-position floating element anchored to a trigger.
 *
 * rc.3 compatibility shim: `useAnchoredPosition` was exported by
 * `@deepseek-ai/dsh-client-ui-primitives` in 0.2.1 but dropped from the rc.3
 * inline module table, which left the installed client factory with an
 * `undefined` hook and unmounted the whole conversation composer slot. This
 * module ports the 0.2.1 implementation (same options, same return shape) so
 * the plugin no longer depends on that export.
 *
 * A portaled panel is positioned from its anchor's viewport rect, which stops
 * being true the moment anything scrolls or the window resizes. This owns
 * that one concern: measure the anchor, prefer the requested side, flip to the
 * other side when it has more room (the composer chip sits at the bottom of
 * the window, so clamping below it used to cover the chip itself), cap the
 * panel's height to the room on the chosen side, and re-run on scroll
 * (capture phase), on resize, and on the panel's own size changes while open.
 */
import { useLayoutEffect, useState, type RefObject } from 'react'

export interface AnchoredPositionOptions {
  readonly open: boolean
  readonly anchorRef: RefObject<HTMLElement | null>
  readonly panelRef: RefObject<HTMLElement | null>
  readonly side?: 'bottom' | 'top' | undefined
  readonly align?: 'start' | 'end' | undefined
  readonly gap: number
  readonly margin: number
}

export interface AnchoredPosition {
  readonly left: number
  readonly top: number
  /** Available height on the chosen side; the panel should not grow past it. */
  readonly maxHeight: number
  readonly placement: 'top' | 'bottom'
}

/** Viewport top clearance that respects frame chrome (mirrors the 0.2.1 helper). */
function overlayTopMargin(min: number): number {
  const root = document.documentElement
  const clearance = Number.parseFloat(getComputedStyle(root).getPropertyValue('--dsh-frame-top-clearance'))
  if (Number.isNaN(clearance)) return min
  return Math.max(min, (root.hasAttribute('data-fullscreen') ? 0 : clearance) + 20)
}

/** Measure the panel without the height cap from the previous placement. */
function naturalHeight(panel: HTMLElement): number {
  const previous = panel.style.maxHeight
  panel.style.maxHeight = 'none'
  const height = panel.offsetHeight
  panel.style.maxHeight = previous
  return height
}

/**
 * Track an anchor and return the panel's fixed coordinates.
 * @returns `left`/`top` for the panel, or `null` before the first measurement.
 */
export function useAnchoredPosition(options: AnchoredPositionOptions): AnchoredPosition | null {
  const { open, anchorRef, panelRef, side = 'bottom', align = 'start', gap, margin } = options
  const [position, setPosition] = useState<AnchoredPosition | null>(null)
  useLayoutEffect(() => {
    if (!open) {
      setPosition(null)
      return
    }
    const place = () => {
      const rect = anchorRef.current?.getBoundingClientRect()
      if (rect === undefined) return
      const panel = panelRef.current
      if (panel === null) return
      const width = panel.offsetWidth
      const height = naturalHeight(panel)
      const topMargin = overlayTopMargin(margin)
      const spaceBelow = Math.max(0, window.innerHeight - margin - rect.bottom - gap)
      const spaceAbove = Math.max(0, rect.top - gap - topMargin)
      const fitsBelow = spaceBelow >= height
      const fitsAbove = spaceAbove >= height
      // Keep the requested side when it fits. Otherwise flip when the other
      // side is roomier, so a bottom-anchored chip opens upward instead of
      // being clamped back over the trigger.
      const placement: 'top' | 'bottom' = side === 'top'
        ? (fitsAbove || (!fitsBelow && spaceAbove >= spaceBelow) ? 'top' : 'bottom')
        : (fitsBelow || (!fitsAbove && spaceBelow >= spaceAbove) ? 'bottom' : 'top')
      const available = placement === 'top' ? spaceAbove : spaceBelow
      const renderedHeight = Math.min(height, available)
      let left = align === 'end' ? rect.right - width : rect.left
      let top = placement === 'top' ? rect.top - gap - renderedHeight : rect.bottom + gap
      if (width > 0) left = Math.min(Math.max(left, margin), window.innerWidth - width - margin)
      top = Math.min(Math.max(top, topMargin), Math.max(topMargin, window.innerHeight - margin - renderedHeight))
      const maxHeight = Math.floor(available)
      setPosition(previous => {
        if (
          previous !== null
          && previous.left === left
          && previous.top === top
          && previous.placement === placement
          && previous.maxHeight === maxHeight
        ) return previous
        return { left, top, maxHeight, placement }
      })
    }
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    const panel = panelRef.current
    let observer: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined' && panel !== null) {
      observer = new ResizeObserver(place)
      observer.observe(panel)
    }
    return () => {
      observer?.disconnect()
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [open, anchorRef, panelRef, side, align, gap, margin])
  return position
}
