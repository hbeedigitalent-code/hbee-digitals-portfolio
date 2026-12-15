'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'

import { cn } from '@/lib/cn'
import { trackGrowthSupportEvent, trackGrowthSupportSubmitted } from '@/lib/analytics'
import TurnstileWidget from '@/components/ui/TurnstileWidget'
import {
  BUDGETS,
  CHALLENGES,
  EMPTY_APPLICATION,
  FIELD_ORDER,
  GROWTH_SUPPORT_CAMPAIGN,
  LIMITS,
  MESSAGES,
  SUPPORT_AREAS,
  TIMINGS,
  applicationErrors,
  fieldError,
  toggleArea,
  type ApplicationAnswers,
  type ApplicationField,
} from '@/lib/growth-support/application'
import { newSubmissionKey } from '../growth-review/form-model'
import { analyticsContext, useChecklistAttribution } from '../bfcm-checklist/useChecklistAttribution'
import { SiteButton, SiteLinkArrow } from '../primitives/SiteButton'
import { FORM_COPY } from './growth-support-content'
import gr from '../growth-review/growth-review.module.css'
import styles from './growth-support.module.css'

type Errors = Partial<Record<ApplicationField, string>>

const SUBMIT_URL = '/api/growth-support-application'
const TERM_KEY = 'hbee.growthSupport.utmTerm.v1'
const fid = (f: ApplicationField) => `gs-${f}`

/** Timing and budget start on their non-committal answers, so a nominated merchant is not forced to decide either before talking to us. */
const FORM_DEFAULTS: ApplicationAnswers = { ...EMPTY_APPLICATION, timing: 'Flexible', budget: BUDGETS[BUDGETS.length - 1] }

/** utm_term is not part of the shared attribution record, so it is remembered for the tab session here. */
function useUtmTerm() {
  const [term, setTerm] = useState<string>()
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search)
      const hasCampaign = Array.from(params.keys()).some((k) => k.startsWith('utm_'))
      if (hasCampaign) window.sessionStorage.setItem(TERM_KEY, (params.get('utm_term') ?? '').trim().slice(0, 120))
      setTerm(window.sessionStorage.getItem(TERM_KEY) || undefined)
    } catch {
      /* attribution is optional */
    }
  }, [])
  return term
}

export function ApplicationForm() {
  const [v, setV] = useState<ApplicationAnswers>(FORM_DEFAULTS)
  const [errors, setErrors] = useState<Errors>({})
  const [hydrated, setHydrated] = useState(false)
  const [started, setStarted] = useState(false)
  const [turnstile, setTurnstile] = useState<string | null>(null)
  const [turnstileKey, setTurnstileKey] = useState(0)
  const [turnstileError, setTurnstileError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  const attribution = useChecklistAttribution()
  const utmTerm = useUtmTerm()
  const key = useRef<string | null>(null)
  const inFlight = useRef(false)
  const trap = useRef<HTMLInputElement>(null)
  const alertRef = useRef<HTMLDivElement>(null)
  const successRef = useRef<HTMLHeadingElement>(null)

  // Until React is running, the button stays disabled so a native submit can never put answers in the address bar.
  useEffect(() => setHydrated(true), [])
  useEffect(() => {
    if (done) successRef.current?.focus()
  }, [done])

  // Stable callbacks: the shared widget re-renders its challenge when they change.
  const onVerify = useCallback((t: string) => {
    setTurnstile(t)
    setTurnstileError(false)
  }, [])
  const onTurnstileError = useCallback(() => setTurnstile(null), [])
  // A long form can outlive a token: draw a fresh challenge instead of leaving an expired one.
  const onExpire = useCallback(() => {
    setTurnstile(null)
    setTurnstileKey((k) => k + 1)
  }, [])

  const start = () => {
    if (started) return
    setStarted(true)
  }

  const set = <K extends ApplicationField>(field: K, value: ApplicationAnswers[K]) => {
    start()
    trackGrowthSupportEvent('growth_support_application_started', analyticsContext(attribution, 'application_form'))
    key.current = null
    const next = { ...v, [field]: value }
    setV(next)
    if (errors[field]) setErrors((e) => ({ ...e, [field]: fieldError(field, next) ?? undefined }))
  }

  const blur = (field: ApplicationField) => {
    const value = v[field]
    if (typeof value === 'string' && value) setErrors((e) => ({ ...e, [field]: fieldError(field, v) ?? undefined }))
  }

  const fail = (message: string) => {
    inFlight.current = false
    setBusy(false)
    setFailure(message)
    // A Turnstile token is single-use: always start a fresh challenge.
    setTurnstile(null)
    setTurnstileKey((k) => k + 1)
    window.setTimeout(() => alertRef.current?.focus(), 0)
  }

  const submit = async () => {
    if (inFlight.current) return
    const found = applicationErrors(v)
    setErrors(found)
    const first = FIELD_ORDER.find((f) => found[f])
    if (first) {
      const node = document.getElementById(fid(first))
      const target = node?.matches('input, select, textarea') ? node : node?.querySelector<HTMLElement>('input')
      target?.focus()
      return
    }
    if (!turnstile) {
      start()
      setTurnstileError(true)
      return
    }

    if (!key.current) key.current = newSubmissionKey()
    const submissionKey = key.current
    inFlight.current = true
    setFailure(null)
    setBusy(true)
    try {
      const res = await fetch(SUBMIT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...v,
          ...attribution,
          ...(utmTerm ? { utm_term: utmTerm } : {}),
          cta: 'growth_support_form',
          hb_extra: trap.current?.value ?? '',
          turnstile_token: turnstile,
          submission_key: submissionKey,
        }),
      })
      const json = await res.json().catch(() => null)
      if (res.ok && json?.success === true) {
        trackGrowthSupportSubmitted(
          { responseOk: res.ok, success: json.success, duplicate: json.duplicate },
          submissionKey,
          analyticsContext(attribution, 'application_form'),
        )
        inFlight.current = false
        setBusy(false)
        setDone(true)
        return
      }
      if (res.status === 429) return fail(MESSAGES.rateLimit)
      if (res.status === 400 && json && typeof json === 'object' && 'retryable' in json) return fail(MESSAGES.turnstileFailed)
      if (res.status === 400) return fail(typeof json?.error === 'string' ? json.error : MESSAGES.rejected)
      if (res.status === 410) return fail(MESSAGES.closed)
      if (res.status === 503) return fail(MESSAGES.unavailable)
      return fail(MESSAGES.server)
    } catch {
      return fail(MESSAGES.offline)
    }
  }

  if (!GROWTH_SUPPORT_CAMPAIGN.applicationsOpen) {
    return (
      <div className={styles.formCard} data-state="closed">
        <h3 className={styles.successTitle}>{FORM_COPY.closedTitle}</h3>
        <p className={styles.successBody}>{FORM_COPY.closedBody}</p>
        <SiteLinkArrow href="/contact" className="min-h-[44px]">Contact Hbee</SiteLinkArrow>
      </div>
    )
  }

  if (done) {
    return (
      <div className={styles.formCard} data-state="sent" role="status">
        <p className={gr.receivedStatus}>
          <span aria-hidden="true" className={gr.receivedStatusNode} />
          Application received
        </p>
        <h3 ref={successRef} tabIndex={-1} className={styles.successTitle}>{FORM_COPY.successTitle}</h3>
        <p className={styles.successBody}>{FORM_COPY.successBody}</p>
        <div className={styles.successLinks}>
          <SiteLinkArrow href="/work" className="min-h-[44px]">See selected work</SiteLinkArrow>
          <SiteLinkArrow href="/how-we-work" className="min-h-[44px]">How Hbee works</SiteLinkArrow>
        </div>
      </div>
    )
  }

  const describedBy = (f: ApplicationField, help?: boolean) =>
    [help ? `${fid(f)}-help` : '', errors[f] ? `${fid(f)}-error` : ''].filter(Boolean).join(' ') || undefined

  const error = (f: ApplicationField) =>
    errors[f] ? (
      <p id={`${fid(f)}-error`} className={gr.error}>
        <span aria-hidden="true" className={gr.errorMark}>!</span>
        {errors[f]}
      </p>
    ) : null

  const required = (
    <>
      {' '}
      <span aria-hidden="true" className={gr.req}>*</span>
    </>
  )

  const text = (
    f: 'name' | 'email' | 'business' | 'store',
    label: string,
    input: React.InputHTMLAttributes<HTMLInputElement>,
  ) => (
    <div className={gr.field}>
      <label htmlFor={fid(f)} className={gr.label}>
        {label}
        {required}
      </label>
      <input
        id={fid(f)}
        {...input}
        value={v[f]}
        maxLength={LIMITS[f]}
        onChange={(e) => set(f, e.target.value)}
        onBlur={() => blur(f)}
        aria-required
        aria-invalid={errors[f] ? true : undefined}
        aria-describedby={describedBy(f)}
        className={cn(gr.input, errors[f] && gr.inputInvalid)}
      />
      {error(f)}
    </div>
  )

  const choice = (type: 'radio' | 'checkbox', f: 'challenge' | 'areas' | 'timing', value: string) => {
    const checked = f === 'areas' ? v.areas.includes(value) : v[f] === value
    return (
      <label key={value} className={cn(gr.choice, type === 'radio' && f === 'timing' ? gr.choiceChip : styles.choiceRow)}>
        <input
          type={type}
          name={`gs-${f}`}
          value={value}
          checked={checked}
          onChange={() => (f === 'areas' ? set('areas', toggleArea(v.areas, value)) : set(f, value))}
          className={gr.choiceInput}
        />
        <span aria-hidden="true" className={gr.choiceMark}>
          <Check className={gr.choiceMarkIcon} strokeWidth={3} />
        </span>
        <span className={gr.choiceLabel}>{value}</span>
      </label>
    )
  }

  const group = (
    f: 'challenge' | 'areas' | 'timing',
    legend: string,
    type: 'radio' | 'checkbox',
    options: readonly string[],
    help?: string,
    optional = false,
  ) => (
    <fieldset id={fid(f)} className={gr.group} aria-describedby={describedBy(f, Boolean(help))}>
      <legend className={gr.legend}>
        {legend}
        {optional ? <span className={styles.optional}> (Optional)</span> : required}
      </legend>
      {help && <p id={`${fid(f)}-help`} className={gr.helper}>{help}</p>}
      <div className={f === 'timing' ? gr.chips : styles.choiceGrid}>{options.map((o) => choice(type, f, o))}</div>
      {error(f)}
    </fieldset>
  )

  return (
    <form
      noValidate
      method="post"
      className={styles.formCard}
      aria-label="Growth Support enquiry"
      onFocus={start}
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <p className={gr.helper}>
        Fields marked <span aria-hidden="true" className={gr.req}>*</span>
        <span className="sr-only">required</span> are required.
      </p>

      <p className={styles.formGroup}>About you and your store</p>
      <div className={styles.fieldGrid}>
        {text('name', 'Full name', { type: 'text', autoComplete: 'name' })}
        {text('email', 'Business email', { type: 'email', inputMode: 'email', autoComplete: 'email', autoCapitalize: 'none', spellCheck: false })}
        {text('business', 'Business or store name', { type: 'text', autoComplete: 'organization' })}
        {text('store', 'Store URL', { type: 'text', inputMode: 'url', autoComplete: 'url', autoCapitalize: 'none', spellCheck: false, placeholder: 'yourstore.com' })}
      </div>

      <p className={styles.formGroup}>What you would like help with</p>
      {group('challenge', 'Biggest current business challenge', 'radio', CHALLENGES)}
      {group('areas', 'Areas of support', 'checkbox', SUPPORT_AREAS, 'Choose any that apply, or ask us to guide you.')}
      {group('timing', 'Preferred project timing', 'radio', TIMINGS, FORM_COPY.timingNote, true)}

      <div className={gr.field}>
        <label htmlFor={fid('budget')} className={gr.label}>
          What investment range are you considering for your first project? <span className={styles.optional}>(Optional)</span>
        </label>
        <select
          id={fid('budget')}
          value={v.budget}
          onChange={(e) => set('budget', e.target.value)}
          aria-required
          aria-invalid={errors.budget ? true : undefined}
          aria-describedby={describedBy('budget', true)}
          className={cn(gr.input, gr.select, errors.budget && gr.inputInvalid)}
        >
          <option value="">Select a range</option>
          {BUDGETS.map((b) => (
            <option key={b} value={b}>{b}</option>
          ))}
        </select>
        <p id={`${fid('budget')}-help`} className={gr.helper}>{FORM_COPY.budgetNote}</p>
        {error('budget')}
      </div>

      <div className={gr.field}>
        <label htmlFor={fid('details')} className={gr.label}>
          Anything else we should know? <span className={styles.optional}>(Optional)</span>
        </label>
        <textarea
          id={fid('details')}
          rows={4}
          maxLength={LIMITS.details}
          value={v.details}
          onChange={(e) => set('details', e.target.value)}
          aria-invalid={errors.details ? true : undefined}
          aria-describedby={describedBy('details')}
          className={cn(gr.input, gr.textarea, errors.details && gr.inputInvalid)}
        />
        {error('details')}
      </div>

      <div aria-hidden="true" className={gr.honeypot}>
        <label>
          Leave this field empty
          <input ref={trap} type="text" name="hb_extra" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>

      {/* The security check loads only once the visitor starts the form. */}
      <div className={gr.turnstile}>
        {started && <TurnstileWidget key={turnstileKey} onVerify={onVerify} onExpire={onExpire} onError={onTurnstileError} />}
        {turnstileError && !turnstile && (
          <p className={gr.error} role="alert">
            <span aria-hidden="true" className={gr.errorMark}>!</span>
            {MESSAGES.turnstile}
          </p>
        )}
      </div>

      {Object.values(errors).some(Boolean) && (
        <p className={gr.error} role="alert">
          <span aria-hidden="true" className={gr.errorMark}>!</span>
          Please check the highlighted fields.
        </p>
      )}

      {failure && (
        <div ref={alertRef} tabIndex={-1} role="alert" className={cn(gr.status, gr.statusError)}>
          <p>
            <span aria-hidden="true" className={gr.errorMark}>!</span>
            {failure}
          </p>
        </div>
      )}

      <SiteButton type="submit" variant="conversion" size="lg" arrow={!busy} disabled={!hydrated || busy} className={gr.quickSubmit}>
        {busy ? (
          <span className={gr.busy}>
            <span aria-hidden="true" className={gr.spinner} />
            {FORM_COPY.busy}
          </span>
        ) : (
          FORM_COPY.submit
        )}
      </SiteButton>
      <p className={gr.quickNote}>
        {FORM_COPY.privacy} See our{' '}
        <Link href="/privacy" className={gr.inlineLink}>Privacy Policy</Link>.
      </p>
    </form>
  )
}
