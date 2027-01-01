'use client'

import { useEffect, useRef, useState } from 'react'

import { TRAFFIC } from './programme-content'
import styles from './growth-programme.module.css'

interface Visitor { x: number; y: number; exit: number; speed: number; fall: number; buys: boolean }

/** Visitors arriving each second. Twice the ads means twice the arrivals and nothing else: the share who buy never changes. */
const PER_SECOND = 8
/** One in twelve buys. A picture of the idea, not a statistic. */
const ONE_IN = 12
const ORDER_FROM = 0.77

const clamp = (n: number) => Math.min(1, Math.max(0, n))

/** A small repeatable crowd: people walk right, most leave on the product page or in the cart, a few reach the order. */
function crowd() {
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  let people: Visitor[] = []
  let due = 0
  let count = 0
  const move = (seconds: number, perSecond: number) => {
    for (due += seconds * perSecond; due > 1; due -= 1) {
      count += 1
      const buys = count % ONE_IN === 5
      people.push({ x: 0, y: random(), exit: buys ? 2 : count % 3 ? 0.3 + random() * 0.14 : 0.6 + random() * 0.13, speed: 0.12 + random() * 0.05, fall: 0, buys })
    }
    for (const person of people) {
      if (person.x >= person.exit || person.fall) person.fall += seconds * 0.75
      else person.x += person.speed * seconds
    }
    people = people.filter((person) => person.fall < 1.3 && person.x < 1.02)
  }
  const settle = (perSecond: number) => { for (let i = 0; i < 260; i += 1) move(0.04, perSecond) }
  return { move, settle, all: () => people }
}

export function TrafficPicture() {
  const [doubled, setDoubled] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const rate = useRef(PER_SECOND)
  const redraw = useRef<() => void>(() => {})

  useEffect(() => {
    const node = canvas.current
    const ctx = node?.getContext('2d')
    if (!node || !ctx) return
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const group = crowd()
    let frame = 0
    let last = 0
    let onScreen = false

    const paint = () => {
      const { clientWidth: w, clientHeight: h } = node
      const r = w < 520 ? 4.5 : 6.5
      ctx.clearRect(0, 0, w, h)
      for (const person of group.all()) {
        const y = (person.y * 0.37 + 0.22 + person.fall * 0.72) * h
        ctx.globalAlpha = person.fall ? clamp(1.5 - person.fall * 1.1) : 1
        ctx.fillStyle = person.fall ? '#a9b6ce' : person.buys && person.x > ORDER_FROM ? '#fc5d1c' : '#0642b3'
        ctx.beginPath()
        ctx.arc(Math.max(r, person.x * w), Math.min(y, h - r), r, 0, 7)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }
    const size = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      node.width = node.clientWidth * ratio
      node.height = node.clientHeight * ratio
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      paint()
    }
    const tick = (now: number) => {
      // Small steps that add up to real time, so a slow phone shows the change just as soon.
      for (let left = Math.min(0.5, (now - last) / 1000); left > 0; left -= 0.05) group.move(Math.min(0.05, left), rate.current)
      last = now
      paint()
      frame = requestAnimationFrame(tick)
    }
    // Runs only while the picture is on screen, and never with reduced motion.
    const sync = () => {
      cancelAnimationFrame(frame)
      if (!onScreen || media.matches) return
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }

    group.settle(rate.current)
    size()
    redraw.current = () => {
      if (!media.matches) return
      group.settle(rate.current)
      paint()
    }
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting
      sync()
    })
    io.observe(node)
    const resize = new ResizeObserver(size)
    resize.observe(node)
    media.addEventListener('change', sync)
    return () => {
      cancelAnimationFrame(frame)
      io.disconnect()
      resize.disconnect()
      media.removeEventListener('change', sync)
    }
  }, [])

  const choose = (next: boolean) => {
    rate.current = next ? PER_SECOND * 2 : PER_SECOND
    setDoubled(next)
    redraw.current()
  }
  const view = doubled ? TRAFFIC.doubled : TRAFFIC.today

  return (
    <figure className={styles.traffic} data-doubled={doubled || undefined}>
      <div className={styles.trafficTop}>
        <figcaption className={styles.trafficTitle}>{view.title}</figcaption>
        <div role="group" aria-label="Amount of traffic" className={styles.switch}>
          <button type="button" aria-pressed={!doubled} onClick={() => choose(false)}>{TRAFFIC.today.button}</button>
          <button type="button" aria-pressed={doubled} onClick={() => choose(true)}>{TRAFFIC.doubled.button}</button>
        </div>
      </div>
      <div role="img" aria-label={view.alt} className={styles.flow}>
        {TRAFFIC.stages.map((stage) => <span key={stage} className={styles.stage}>{stage}</span>)}
        <canvas ref={canvas} />
      </div>
      <p role="status" className={styles.trafficText}>{view.text}</p>
      <div className={styles.legend}>
        {TRAFFIC.legend.map((label) => <span key={label}>{label}</span>)}
        <em>{TRAFFIC.note}</em>
      </div>
    </figure>
  )
}
