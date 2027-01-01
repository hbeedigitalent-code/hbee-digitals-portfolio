'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type InputHTMLAttributes } from 'react'
import { Check } from 'lucide-react'

import TurnstileWidget from '@/components/ui/TurnstileWidget'
import { cn } from '@/lib/cn'
import {
  EMPTY_ANSWERS,
  LIMITS,
  OPTIONS,
  QUESTION,
  STEPS,
  answerErrors,
  fieldError,
  firstName,
  isAsked,
  sourceFromSearch,
  toggleChoice,
  watchFor,
  type ProgrammeAnswers,
  type ProgrammeField,
} from '@/lib/growth-programme/application'
import { GROWTH_PROGRAMME } from '@/lib/growth-programme/settings'
import { COMPANY } from '@/lib/site/company'
import { useChecklistAttribution } from '../bfcm-checklist/useChecklistAttribution'
import { newSubmissionKey } from '../growth-review/form-model'
import { SiteButton } from '../primitives/SiteButton'
import { ClosedMessage } from './ClosedMessage'
import { FORM } from './programme-content'
import gr from '../growth-review/growth-review.module.css'
import shared from '../growth-support/growth-support.module.css'
import styles from './growth-programme.module.css'

type Errors = Partial<Record<ProgrammeField, string>>

const SUBMIT_URL = '/api/growth-programme-application'
const SOURCE_KEY = 'hbee.growthProgramme.source.v1'
const fid = (f: ProgrammeField) => `gp-${f}`

/** The link's ref or utm_source, remembered for the tab so browsing the site first does not lose it. */
function useSource() {
  const [source, setSource] = useState('')
  useEffect(() => {
    const fresh = sourceFromSearch(window.location.search)
    setSource(fresh)
    try {
      if (fresh) window.sessionStorage.setItem(SOURCE_KEY, fresh)
      else setSource(window.sessionStorage.getItem(SOURCE_KEY) ?? '')
    } catch {
      /* the link's own value still applies */
    }
  }, [])
  return source
}

type TextField = 'store' | 'shop' | 'name' | 'email' | 'phone'
type OneChoice = 'firstOrder' | 'sales' | 'frequency' | 'visitors' | 'problem' | 'readiness' | 'contact'
type ManyChoices = 'sources' | 'tried'

const LAST_STEP = STEPS.length - 1
const OPTIONAL: readonly ProgrammeField[] = ['shop', 'goal']
const stepOf = (field: ProgrammeField) => STEPS.findIndex((step) => step.fields.includes(field))

export function ProgrammeForm() {
  const [answers, setAnswers] = useState<ProgrammeAnswers>(EMPTY_ANSWERS)
  const [errors, setErrors] = useState<Errors>({})
  const [step, setStep] = useState(0)
  const [hydrated, setHydrated] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [challenge, setChallenge] = useState(0)
  const [tokenMissing, setTokenMissing] = useState(false)
  const [busy, setBusy] = useState(false)
  /** null: no failure. A string adds a specific reason under the approved message. */
  const [failure, setFailure] = useState<string | null>(null)
  const [closed, setClosed] = useState(!GROWTH_PROGRAMME.applicationsOpen)
  const [sentTo, setSentTo] = useState<{ name: string; watch: string } | null>(null)

  const source = useSource()
  const attribution = useChecklistAttribution()
  const submissionKey = useRef<string | null>(null)
  const inFlight = useRef(false)
  const trap = useRef<HTMLInputElement>(null)
  const alertRef = useRef<HTMLDivElement>(null)
  const successRef = useRef<HTMLHeadingElement>(null)
  const stepRef = useRef<HTMLHeadingElement>(null)
  /** What to do once a new step is on screen: focus this question, or the step's own heading. */
  const arrive = useRef<ProgrammeField | 'heading' | null>(null)

  // Until React is running the button stays disabled, so a native submit can never put answers in the address bar.
  useEffect(() => setHydrated(true), [])
  useEffect(() => {
    if (sentTo) bringIn(successRef.current)
  }, [sentTo])
  useEffect(() => {
    const target = arrive.current
    arrive.current = null
    if (target === 'heading') bringIn(stepRef.current)
    else if (target) focusField(target)
  }, [step])

  // Stable callbacks: the shared widget redraws its challenge when they change.
  const onVerify = useCallback((value: string) => {
    setToken(value)
    setTokenMissing(false)
  }, [])
  const onChallengeError = useCallback(() => setToken(null), [])
  const newChallenge = useCallback(() => {
    setToken(null)
    setChallenge((n) => n + 1)
  }, [])

  const set = <F extends ProgrammeField>(field: F, value: ProgrammeAnswers[F]) => {
    submissionKey.current = null
    const next = { ...answers, [field]: value }
    setAnswers(next)
    if (errors[field]) setErrors((e) => ({ ...e, [field]: fieldError(field, next) ?? undefined }))
  }

  const goTo = (next: number, focus: ProgrammeField | 'heading' = 'heading') => {
    if (next === step) return focus === 'heading' ? undefined : focusField(focus)
    arrive.current = focus
    // A security check belongs to one visit to the last step.
    setToken(null)
    setTokenMissing(false)
    setFailure(null)
    setStep(next)
  }

  // Checked on Continue and Send, never on blur: a message appearing mid-tap moves the page and the tap misses its target.
  /** Shows what is missing in these questions and moves to the first one. True when nothing is. */
  const passes = (fields: readonly ProgrammeField[]) => {
    const found = answerErrors(answers, fields)
    setErrors((e) => ({ ...e, ...Object.fromEntries(fields.map((f) => [f, found[f]])) }))
    const first = fields.find((f) => found[f])
    if (first) goTo(stepOf(first), first)
    return !first
  }

  const fail = (detail = '') => {
    setFailure(detail)
    newChallenge() // a token is single-use
    window.setTimeout(() => alertRef.current?.focus(), 0)
  }

  const send = async () => {
    if (inFlight.current || !passes(STEPS.flatMap((s) => s.fields))) return
    if (!token) return setTokenMissing(true)

    submissionKey.current ??= newSubmissionKey()
    inFlight.current = true
    setFailure(null)
    setBusy(true)
    try {
      const asked = Object.fromEntries(Object.entries(answers).filter(([field]) => isAsked(field as ProgrammeField, answers)))
      const res = await fetch(SUBMIT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...asked,
          ...attribution,
          source,
          hb_extra: trap.current?.value ?? '',
          turnstile_token: token,
          submission_key: submissionKey.current,
        }),
      })
      const json = await res.json().catch(() => null)
      // Success only when the server says the application is saved.
      if (res.ok && json?.success === true) setSentTo({ name: firstName(answers.name), watch: watchFor(answers.contact) })
      else if (res.status === 410) setClosed(true)
      else fail(typeof json?.detail === 'string' ? json.detail : '')
    } catch {
      fail()
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  if (sentTo) {
    const success = FORM.success(sentTo.name, sentTo.watch)
    return (
      <div className={shared.formCard} data-state="sent" role="status">
        <h3 ref={successRef} tabIndex={-1} className={cn(shared.successTitle, styles.breakAnywhere)}>{success.title}</h3>
        {success.text.map((line) => <p key={line} className={shared.successBody}>{line}</p>)}
      </div>
    )
  }

  if (closed) {
    return (
      <div className={shared.formCard} data-state="closed" role="status">
        <ClosedMessage className={shared.successBody} />
      </div>
    )
  }

  const describedBy = (f: ProgrammeField, help = false) =>
    [help ? `${fid(f)}-help` : '', errors[f] ? `${fid(f)}-error` : ''].filter(Boolean).join(' ') || undefined
  const error = (f: ProgrammeField) =>
    errors[f] ? (
      <p id={`${fid(f)}-error`} className={gr.error}>
        <span aria-hidden="true" className={gr.errorMark}>!</span>
        {errors[f]}
      </p>
    ) : null
  const optional = (f: ProgrammeField) => OPTIONAL.includes(f) && <span className={shared.optional}> (Optional)</span>

  const text = (f: TextField, input: InputHTMLAttributes<HTMLInputElement>) => (
    <div className={gr.field}>
      <label htmlFor={fid(f)} className={gr.legend}>{QUESTION[f]}{optional(f)}</label>
      <input
        id={fid(f)}
        name={f}
        {...input}
        value={answers[f]}
        maxLength={LIMITS[f]}
        onChange={(e) => set(f, e.target.value)}
        aria-required={!OPTIONAL.includes(f) || undefined}
        aria-invalid={errors[f] ? true : undefined}
        aria-describedby={describedBy(f)}
        className={cn(gr.input, styles.formInput, errors[f] && gr.inputInvalid)}
      />
      {error(f)}
    </div>
  )

  const tick = (label: string, input: InputHTMLAttributes<HTMLInputElement>) => (
    <label key={label} className={cn(gr.choice, gr.choiceChip)}>
      <input {...input} className={gr.choiceInput} />
      <span aria-hidden="true" className={gr.choiceMark}>
        <Check className={gr.choiceMarkIcon} strokeWidth={3} />
      </span>
      <span className={gr.choiceLabel}>{label}</span>
    </label>
  )
  const one = (f: OneChoice) => (
    <fieldset id={fid(f)} className={gr.group} aria-describedby={describedBy(f)}>
      <legend className={gr.legend}>{QUESTION[f]}</legend>
      <div className={gr.chips}>
        {OPTIONS[f].map((option) => tick(option, { type: 'radio', name: f, value: option, checked: answers[f] === option, onChange: () => set(f, option) }))}
      </div>
      {error(f)}
    </fieldset>
  )
  const many = (f: ManyChoices) => (
    <fieldset id={fid(f)} className={gr.group} aria-describedby={describedBy(f)}>
      <legend className={gr.legend}>{QUESTION[f]}<span className={shared.optional}> Choose all that fit</span></legend>
      <div className={gr.chips}>
        {OPTIONS[f].map((option) => tick(option, { type: 'checkbox', name: f, value: option, checked: answers[f].includes(option), onChange: () => set(f, toggleChoice(answers[f], option)) }))}
      </div>
      {error(f)}
    </fieldset>
  )

  const screens = [
    <>
      {text('store', { type: 'text', inputMode: 'url', autoComplete: 'url', autoCapitalize: 'none', spellCheck: false, placeholder: 'yourstore.com' })}
      {text('shop', { type: 'text', autoComplete: 'organization' })}
      <div id={fid('shopify')} className={gr.group}>
        <div className={gr.chips}>
          {tick(QUESTION.shopify, {
            type: 'checkbox', name: 'shopify', value: 'Yes', checked: answers.shopify === 'Yes', onChange: (e) => set('shopify', e.target.checked ? 'Yes' : ''),
            'aria-required': true, 'aria-invalid': errors.shopify ? true : undefined, 'aria-describedby': describedBy('shopify'),
          })}
        </div>
        {error('shopify')}
      </div>
    </>,
    <>
      {one('firstOrder')}
      {isAsked('sales', answers) && one('sales')}
      {isAsked('frequency', answers) && one('frequency')}
    </>,
    <>
      {one('visitors')}
      {many('sources')}
    </>,
    <>
      {one('problem')}
      {many('tried')}
      {one('readiness')}
    </>,
    <>
      {text('name', { type: 'text', autoComplete: 'name' })}
      {text('email', { type: 'email', autoComplete: 'email', autoCapitalize: 'none', spellCheck: false })}
      {one('contact')}
      {isAsked('phone', answers) && text('phone', { type: 'tel', autoComplete: 'tel', placeholder: '+44 7700 900123' })}
      <div className={gr.field}>
        <label htmlFor={fid('goal')} className={gr.legend}>{QUESTION.goal}{optional('goal')}</label>
        <textarea
          id={fid('goal')}
          name="goal"
          rows={3}
          maxLength={LIMITS.goal}
          value={answers.goal}
          onChange={(e) => set('goal', e.target.value)}
          aria-describedby={describedBy('goal')}
          className={cn(gr.input, styles.formInput, styles.goal)}
        />
        {error('goal')}
      </div>
    </>,
  ]

  return (
    <form
      noValidate
      method="post"
      className={shared.formCard}
      aria-label="Programme application"
      aria-busy={busy || undefined}
      onSubmit={(e) => {
        e.preventDefault()
        if (step === LAST_STEP) void send()
        else if (passes(STEPS[step].fields)) goTo(step + 1)
      }}
    >
      <div>
        <div role="progressbar" aria-label="Application progress" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1} aria-valuetext={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step].title}`} className={styles.progress}>
          {STEPS.map((s, i) => <span key={s.title} data-done={i <= step || undefined} />)}
        </div>
        <div className={styles.stepHead}>
          <h3 ref={stepRef} tabIndex={-1}>{STEPS[step].title}</h3>
          <p>Step {step + 1} of {STEPS.length}</p>
        </div>
      </div>

      <div key={step} className={styles.stepBody}>{screens[step]}</div>

      <input type="hidden" name="source" value={source} readOnly />
      <div aria-hidden="true" className={gr.honeypot}>
        <label>
          Leave this field empty
          <input ref={trap} type="text" name="hb_extra" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>

      {/* The security check loads only on the last step, so it is fresh when the application is sent. */}
      {step === LAST_STEP && (
        <div className={gr.turnstile}>
          <TurnstileWidget key={challenge} onVerify={onVerify} onExpire={newChallenge} onError={onChallengeError} />
          {tokenMissing && !token && (
            <p className={gr.error} role="alert">
              <span aria-hidden="true" className={gr.errorMark}>!</span>
              Please complete the security check.
            </p>
          )}
        </div>
      )}

      {failure !== null && (
        <div ref={alertRef} tabIndex={-1} role="alert" className={cn(gr.status, gr.statusError, styles.failure)}>
          <p>
            <span aria-hidden="true" className={gr.errorMark}>!</span>
            {FORM.error}{' '}
            <a href={COMPANY.whatsapp.href} target="_blank" rel="noopener noreferrer" className={styles.phone}>
              {COMPANY.whatsapp.display}<span className="sr-only"> (opens in a new tab)</span>
            </a>
            .
          </p>
          {failure && <p>{failure}</p>}
        </div>
      )}

      <div className={styles.formActions}>
        {step > 0 && <SiteButton variant="tertiary" arrow={false} disabled={busy} onClick={() => goTo(step - 1)}>{FORM.back}</SiteButton>}
        <SiteButton key={step === LAST_STEP ? 'send' : 'next'} type="submit" variant="conversion" size="lg" arrow={!busy} purpose={step === LAST_STEP ? 'submit' : 'next'} disabled={!hydrated || busy} className={styles.formNext}>
          {busy ? (
            <span className={gr.busy}>
              <span aria-hidden="true" className={gr.spinner} />
              {FORM.busy}
            </span>
          ) : step === LAST_STEP ? FORM.button : FORM.next}
        </SiteButton>
      </div>
      {step === LAST_STEP && (
        <p className={gr.quickNote}>
          {FORM.privacy} <Link href="/privacy" className={gr.inlineLink}>Privacy Policy</Link>
        </p>
      )}
    </form>
  )
}

function focusField(field: ProgrammeField) {
  const node = document.getElementById(fid(field))
  const target = node?.matches('input, textarea') ? node : node?.querySelector<HTMLElement>('input')
  target?.focus()
}

/** Focus a heading and make sure the top of the form is in view, without a jump when it already is. */
function bringIn(node: HTMLElement | null) {
  if (!node) return
  node.focus({ preventScroll: true })
  const card = node.closest('form, [data-state]') ?? node
  const { top } = card.getBoundingClientRect()
  if (top < 80 || top > window.innerHeight * 0.4) card.scrollIntoView({ block: 'start', behavior: 'instant' as ScrollBehavior })
}
