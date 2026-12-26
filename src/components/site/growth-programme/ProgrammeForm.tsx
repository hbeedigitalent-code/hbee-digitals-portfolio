'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type InputHTMLAttributes } from 'react'
import { Check } from 'lucide-react'

import TurnstileWidget from '@/components/ui/TurnstileWidget'
import { cn } from '@/lib/cn'
import {
  EMPTY_ANSWERS,
  FIELD_ORDER,
  LIMITS,
  MONTHLY_ORDERS,
  PROBLEMS,
  answerErrors,
  fieldError,
  sourceFromSearch,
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

export function ProgrammeForm() {
  const [answers, setAnswers] = useState<ProgrammeAnswers>(EMPTY_ANSWERS)
  const [errors, setErrors] = useState<Errors>({})
  const [hydrated, setHydrated] = useState(false)
  const [started, setStarted] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [challenge, setChallenge] = useState(0)
  const [tokenMissing, setTokenMissing] = useState(false)
  const [busy, setBusy] = useState(false)
  /** null: no failure. A string adds a specific reason under the approved message. */
  const [failure, setFailure] = useState<string | null>(null)
  const [closed, setClosed] = useState(!GROWTH_PROGRAMME.applicationsOpen)
  const [sentTo, setSentTo] = useState<{ name: string; email: string } | null>(null)

  const source = useSource()
  const attribution = useChecklistAttribution()
  const submissionKey = useRef<string | null>(null)
  const inFlight = useRef(false)
  const trap = useRef<HTMLInputElement>(null)
  const alertRef = useRef<HTMLDivElement>(null)
  const successRef = useRef<HTMLHeadingElement>(null)

  // Until React is running the button stays disabled, so a native submit can never put answers in the address bar.
  useEffect(() => setHydrated(true), [])
  useEffect(() => {
    if (sentTo) successRef.current?.focus()
  }, [sentTo])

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

  const set = (field: ProgrammeField, value: string) => {
    submissionKey.current = null
    const next = { ...answers, [field]: value }
    setAnswers(next)
    if (errors[field]) setErrors((e) => ({ ...e, [field]: fieldError(field, next) ?? undefined }))
  }
  const blur = (field: ProgrammeField) => {
    if (answers[field]) setErrors((e) => ({ ...e, [field]: fieldError(field, answers) ?? undefined }))
  }
  const focusField = (field: ProgrammeField) => {
    const node = document.getElementById(fid(field))
    const target = node?.matches('input, textarea') ? node : node?.querySelector<HTMLElement>('input')
    target?.focus()
  }

  const fail = (detail = '') => {
    setFailure(detail)
    newChallenge() // a token is single-use
    window.setTimeout(() => alertRef.current?.focus(), 0)
  }

  const send = async () => {
    if (inFlight.current) return
    const found = answerErrors(answers)
    setErrors(found)
    const first = FIELD_ORDER.find((f) => found[f])
    if (first) return focusField(first)
    if (!token) {
      setStarted(true)
      setTokenMissing(true)
      return
    }

    submissionKey.current ??= newSubmissionKey()
    inFlight.current = true
    setFailure(null)
    setBusy(true)
    try {
      const res = await fetch(SUBMIT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...answers,
          ...attribution,
          source,
          hb_extra: trap.current?.value ?? '',
          turnstile_token: token,
          submission_key: submissionKey.current,
        }),
      })
      const json = await res.json().catch(() => null)
      if (res.ok && json?.success === true) setSentTo({ name: answers.name.trim(), email: answers.email.trim() })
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
    const success = FORM.success(sentTo.name, sentTo.email)
    return (
      <div className={shared.formCard} data-state="sent" role="status">
        <h3 ref={successRef} tabIndex={-1} className={shared.successTitle}>{success.title}</h3>
        <p className={cn(shared.successBody, styles.breakAnywhere)}>{success.text}</p>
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
  const mark = (optional: boolean) =>
    optional ? <span className={shared.optional}> (Optional)</span> : <span aria-hidden="true" className={gr.req}>{'\u00a0*'}</span>

  const text = (f: 'name' | 'store' | 'email' | 'whatsapp', label: string, input: InputHTMLAttributes<HTMLInputElement>, help?: string) => (
    <div className={gr.field}>
      <label htmlFor={fid(f)} className={gr.label}>
        {label}
        {mark(f === 'whatsapp')}
      </label>
      <input
        id={fid(f)}
        name={f}
        {...input}
        value={answers[f]}
        maxLength={LIMITS[f]}
        onChange={(e) => set(f, e.target.value)}
        onBlur={() => blur(f)}
        aria-required={f !== 'whatsapp' || undefined}
        aria-invalid={errors[f] ? true : undefined}
        aria-describedby={describedBy(f, Boolean(help))}
        className={cn(gr.input, errors[f] && gr.inputInvalid)}
      />
      {help && <p id={`${fid(f)}-help`} className={gr.helper}>{help}</p>}
      {error(f)}
    </div>
  )

  const choices = (f: 'problem' | 'orders', legend: string, options: readonly string[]) => (
    <fieldset id={fid(f)} className={gr.group} aria-describedby={describedBy(f)}>
      <legend className={gr.legend}>
        {legend}
        {mark(false)}
      </legend>
      <div className={f === 'orders' ? gr.chips : shared.choiceGrid}>
        {options.map((option) => (
          <label key={option} className={cn(gr.choice, f === 'orders' ? gr.choiceChip : shared.choiceRow)}>
            <input
              type="radio"
              name={f}
              value={option}
              required
              checked={answers[f] === option}
              onChange={() => set(f, option)}
              className={gr.choiceInput}
            />
            <span aria-hidden="true" className={gr.choiceMark}>
              <Check className={gr.choiceMarkIcon} strokeWidth={3} />
            </span>
            <span className={gr.choiceLabel}>{option}</span>
          </label>
        ))}
      </div>
      {error(f)}
    </fieldset>
  )

  return (
    <form
      noValidate
      method="post"
      className={shared.formCard}
      aria-label="Programme application"
      aria-busy={busy || undefined}
      onFocus={() => setStarted(true)}
      onSubmit={(e) => {
        e.preventDefault()
        void send()
      }}
    >
      <p className={gr.helper}>
        Fields marked <span aria-hidden="true" className={gr.req}>*</span>
        <span className="sr-only">with a star</span> are required.
      </p>

      <div className={shared.fieldGrid}>
        {text('name', 'Your name', { type: 'text', autoComplete: 'name' })}
        {text('store', 'Store website', { type: 'text', inputMode: 'url', autoComplete: 'url', autoCapitalize: 'none', spellCheck: false, placeholder: 'yourstore.com' })}
        {text('email', 'Email', { type: 'email', autoComplete: 'email', autoCapitalize: 'none', spellCheck: false })}
        {text('whatsapp', 'WhatsApp number', { type: 'tel', autoComplete: 'tel' }, 'Include your country code.')}
      </div>

      {choices('problem', 'What is holding your store back most?', PROBLEMS)}
      {choices('orders', 'Orders in a normal month', MONTHLY_ORDERS)}

      <div className={gr.field}>
        <label htmlFor={fid('tried')} className={gr.label}>
          What have you already tried?
          {mark(true)}
        </label>
        <textarea
          id={fid('tried')}
          name="tried"
          rows={4}
          maxLength={LIMITS.tried}
          value={answers.tried}
          onChange={(e) => set('tried', e.target.value)}
          aria-invalid={errors.tried ? true : undefined}
          aria-describedby={describedBy('tried', true)}
          className={cn(gr.input, gr.textarea, errors.tried && gr.inputInvalid)}
        />
        <p id={`${fid('tried')}-help`} className={gr.helper}>Up to {LIMITS.tried} characters.</p>
        {error('tried')}
      </div>

      <input type="hidden" name="source" value={source} readOnly />
      <div aria-hidden="true" className={gr.honeypot}>
        <label>
          Leave this field empty
          <input ref={trap} type="text" name="hb_extra" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>

      {/* The security check loads only once the visitor starts the form. */}
      <div className={gr.turnstile}>
        {started && <TurnstileWidget key={challenge} onVerify={onVerify} onExpire={newChallenge} onError={onChallengeError} />}
        {tokenMissing && !token && (
          <p className={gr.error} role="alert">
            <span aria-hidden="true" className={gr.errorMark}>!</span>
            Please complete the security check.
          </p>
        )}
      </div>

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

      <SiteButton type="submit" variant="conversion" size="lg" arrow={!busy} disabled={!hydrated || busy} className={gr.quickSubmit}>
        {busy ? (
          <span className={gr.busy}>
            <span aria-hidden="true" className={gr.spinner} />
            {FORM.busy}
          </span>
        ) : (
          FORM.button
        )}
      </SiteButton>
      <p className={gr.quickNote}>
        {FORM.privacy} <Link href="/privacy" className={gr.inlineLink}>Privacy Policy</Link>
      </p>
    </form>
  )
}
