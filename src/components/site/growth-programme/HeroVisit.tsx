'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'

import { SiteImage } from '../primitives/SiteImage'
import { BACKPACK, VISIT } from './programme-content'
import styles from './growth-programme.module.css'

/** How long each moment stays, in ms. */
const TIMES = [3200, 2600, 3400, 2400]
const LAST = VISIT.steps.length - 1
/** The visit plays twice by itself, resting on its last moment in between. After that it waits for the visitor. */
const AUTO_PLAYS = 2
const REST = 6000

/** idle: not started. stopped: the visitor picked a moment. ended: resting on the last one. */
type Mode = 'idle' | 'playing' | 'paused' | 'stopped' | 'ended'

/**
 * The sample visit: four moments, told like a story on a phone. The progress bar's own CSS animation is the clock, so pausing it
 * pauses the story exactly where it is. It runs only while the cart is on screen. With reduced motion nothing plays: the last
 * moment is shown and the four bars still open each moment.
 */
export function HeroVisit() {
  const [step, setStep] = useState(0)
  const [mode, setMode] = useState<Mode>('idle')
  const [visible, setVisible] = useState(false)
  const [calm, setCalm] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  const plays = useRef(0)
  /** Once the visitor uses a control, nothing starts by itself again. */
  const touched = useRef(false)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => {
      setCalm(media.matches)
      if (!media.matches) return
      setStep(LAST)
      setMode('ended')
    }
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    const node = card.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    let onScreen = false
    const sync = () => setVisible(onScreen && !document.hidden)
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting
      sync()
    }, { threshold: 0.5 })
    io.observe(node)
    document.addEventListener('visibilitychange', sync)
    return () => {
      io.disconnect()
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  const play = () => {
    plays.current += 1
    setStep(0)
    setMode('playing')
  }

  useEffect(() => {
    if (!visible || calm || touched.current) return
    if (mode === 'idle') return play()
    if (mode !== 'ended' || plays.current >= AUTO_PLAYS) return
    const timer = window.setTimeout(play, REST)
    return () => window.clearTimeout(timer)
  }, [visible, calm, mode])

  const next = () => {
    if (step < LAST) setStep(step + 1)
    else setMode('ended')
  }
  const choose = (index: number) => {
    touched.current = true
    setStep(index)
    setMode(index === LAST ? 'ended' : 'stopped')
  }
  const press = () => {
    touched.current = true
    if (mode === 'playing') return setMode('paused')
    if (mode === 'ended') return play()
    if (mode === 'stopped') setStep(step + 1)
    setMode('playing')
  }

  const inRun = mode === 'playing' || mode === 'paused'
  const control = mode === 'playing' ? { label: 'Pause the visit', Icon: Pause } : mode === 'ended' ? { label: 'Play the visit again', Icon: RotateCcw } : { label: 'Play the visit', Icon: Play }
  const { cart } = VISIT
  const left = step === LAST

  return (
    <div
      data-hero-visual=""
      data-step={step}
      data-mode={mode}
      data-running={mode === 'playing' && visible ? '' : undefined}
      className={styles.visit}
      style={{ '--t': `${TIMES[step]}ms` } as CSSProperties}
    >
      <div className={styles.photo}>
        <SiteImage src={VISIT.image.src} alt={VISIT.image.alt} priority sizes="(min-width: 900px) 1460px, 640px" className={styles.photoImage} />
      </div>

      <div className={styles.visitTop}>
        <div role="group" aria-label="Moments of the visit" className={styles.bars}>
          {VISIT.steps.map((label, i) => (
            <button key={label} type="button" aria-label={`Moment ${i + 1} of ${LAST + 1}: ${label}`} aria-current={i === step ? 'step' : undefined} onClick={() => choose(i)}>
              <span>
                <i
                  data-state={i < step ? 'done' : i > step || mode === 'idle' ? 'ahead' : inRun ? 'run' : 'done'}
                  onAnimationEnd={i === step && inRun ? next : undefined}
                />
              </span>
            </button>
          ))}
        </div>
        <div className={styles.visitCaption}>
          <p key={step}>{VISIT.steps[step]}</p>
          {!calm && (
            <button type="button" aria-label={control.label} onClick={press}>
              <control.Icon aria-hidden="true" size={18} strokeWidth={2.5} />
            </button>
          )}
        </div>
      </div>

      <div className={styles.thoughts}>
        {VISIT.thoughts.map((thought, i) => <p key={thought} aria-hidden={step < i + 2}>{thought}</p>)}
      </div>

      <div ref={card} className={styles.cart}>
        <div className={styles.cartViews}>
          {/* Pictures of buttons, not controls. */}
          <div aria-hidden={step > 0} className={styles.productView}>
            <div className={styles.productPhoto}><SiteImage src={VISIT.product.image} alt="" sizes="360px" /></div>
            <p className={styles.productLine}><b>{cart.product}</b> <b>{cart.price}</b></p>
            <p aria-hidden="true" className={styles.cartButton}>{VISIT.product.button}</p>
          </div>
          <div aria-hidden={step < 1} className={styles.cartView}>
            <p className={styles.cartHead}><b>{cart.title}</b> <span>{left ? cart.status : cart.count}</span></p>
            <div className={styles.cartItem}>
              <span className={styles.cartThumb}><SiteImage src={BACKPACK} alt="" sizes="64px" /></span>
              <p><b>{cart.product}</b> {cart.variant}</p>
              <b>{cart.price}</b>
            </div>
            <p className={styles.cartRow}><span>{cart.delivery.label}</span> <b>{cart.delivery.value}</b></p>
            <p aria-hidden="true" className={styles.cartButton}>{cart.button}</p>
          </div>
        </div>
        <p className={styles.cartNote}>{VISIT.note}</p>
      </div>
    </div>
  )
}
