/* globals describe, expect, it, beforeEach, afterEach, container, jasmine */

import { SVG, Timeline } from '../../../src/main.js'
import { getWindow } from '../../../src/utils/window.js'
import Animator from '../../../src/animation/Animator.js'
import Queue from '../../../src/animation/Queue.js'

// Exact matrix strings from the sign-slant specification
const K = '0.9999999999999999'
const SKEW_ORIGIN_10_20 = `matrix(1,0,${K},1,-19.999999999999996,0)`
const SKEW_CENTER = `matrix(1,0,${K},1,-5,0)`
const SKEW_45_10 =
  'matrix(1,0.17632698070846498,0.9999999999999999,1,-5,-0.8816349035423245)'
const SCALE_CENTER = 'matrix(2,0,0,2,-5,-5)'

describe('sign-slant task scenarios', () => {
  beforeEach(() => {
    jasmine.RequestAnimationFrame.install(getWindow())
    Animator.timeouts = new Queue()
    Animator.frames = new Queue()
    Animator.immediates = new Queue()
    Animator.nextDraw = null
  })

  afterEach(() => {
    getWindow().cancelAnimationFrame(Animator.nextDraw)
    jasmine.RequestAnimationFrame.uninstall(getWindow())
  })

  function makeSign() {
    const draw = SVG().addTo(container).size(400, 400)
    return draw.rect(10, 10).move(0, 0)
  }

  // Three segments: x 0->100 (1000ms), y 0->40 (200ms, pinned at t=0),
  // then x 100->0 (1000ms). The y segment is scheduled between the two x
  // moves but starts at time 0, so the return x move must chain after the
  // longer preceding segment (the 1000ms x move), not after the y move.
  function scheduleInterleaved(board) {
    board.animate(1000).ease('-').x(100)
    board.animate(200, 0, 'start').ease('-').y(40)
    board.animate(1000).ease('-').x(0)
  }

  // Control: the two x moves are scheduled directly back to back.
  function scheduleAdjacent(board) {
    board.animate(1000).ease('-').x(100)
    board.animate(1000).ease('-').x(0)
  }

  describe('skew() single angle is skewX only', () => {
    it('writes matrix(1,0,tan45,1,-20,0) for skew(45, 10, 20)', () => {
      const sign = makeSign()
      sign.skew(45, 10, 20)
      expect(sign.attr('transform')).toBe(SKEW_ORIGIN_10_20)
    })

    it('keeps the y-skew slot at 0 when the origin follows the center', () => {
      const sign = makeSign()
      sign.skew(45)
      expect(sign.attr('transform')).toBe(SKEW_CENTER)
    })

    it('produces the same matrix from the object form { skew: 45, origin }', () => {
      const sign = makeSign()
      sign.transform({ skew: 45, origin: [10, 20] }, true)
      expect(sign.attr('transform')).toBe(SKEW_ORIGIN_10_20)
    })

    it('keeps both shear slots for two angles skew(45, 10)', () => {
      const sign = makeSign()
      sign.skew(45, 10)
      expect(sign.attr('transform')).toBe(SKEW_45_10)
    })

    it('keeps the y slot at 0 for four args skew(45, 0, 10, 20)', () => {
      const sign = makeSign()
      sign.skew(45, 0, 10, 20)
      expect(sign.attr('transform')).toBe(SKEW_ORIGIN_10_20)
    })

    it('leaves scale(2) around the center untouched', () => {
      const sign = makeSign()
      sign.scale(2)
      expect(sign.attr('transform')).toBe(SCALE_CENTER)
    })
  })

  describe('timeline chaining', () => {
    it('makes the return x move wait for the longer preceding segment', () => {
      const timeline = new Timeline(() => 0)
      const sign = makeSign()
      sign.timeline(timeline)
      scheduleInterleaved(sign)

      expect(timeline._runners.map((info) => info.start)).toEqual([0, 0, 1000])

      timeline.time(500)
      expect(sign.x()).toBe(50)
      expect(sign.y()).toBe(40)

      timeline.time(1000)
      expect(sign.x()).toBe(100)
      expect(sign.y()).toBe(40)

      timeline.time(1500)
      expect(sign.x()).toBe(50)
      expect(sign.y()).toBe(40)

      timeline.time(2000)
      expect(sign.x()).toBe(0)
      expect(sign.y()).toBe(40)
    })

    it('samples 50/100/50/0 when the two x moves are adjacent', () => {
      const timeline = new Timeline(() => 0)
      const sign = makeSign()
      sign.timeline(timeline)
      scheduleAdjacent(sign)

      expect(timeline._runners.map((info) => info.start)).toEqual([0, 1000])

      timeline.time(500)
      expect(sign.x()).toBe(50)
      timeline.time(1000)
      expect(sign.x()).toBe(100)
      timeline.time(1500)
      expect(sign.x()).toBe(50)
      timeline.time(2000)
      expect(sign.x()).toBe(0)
    })

    it('skews the sign first and slides it out: at 500ms x is 50 with the corrected skew matrix', () => {
      const timeline = new Timeline(() => 0)
      const sign = makeSign()
      sign.skew(45, 10, 20)
      sign.timeline(timeline)
      scheduleInterleaved(sign)

      timeline.time(500)

      expect(sign.x()).toBe(50)
      expect(sign.y()).toBe(40)
      expect(sign.attr('transform')).toBe(SKEW_ORIGIN_10_20)
    })
  })
})
