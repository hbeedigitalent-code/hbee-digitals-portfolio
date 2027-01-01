'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

import { CHECK, checkResult, type CheckAnswer } from './programme-content'
import styles from './growth-programme.module.css'

/** Five yes/no questions and what the answers suggest. Native radios; nothing is sent or saved. `children` is the Apply button. */
export function StoreCheck({ children }: { children?: ReactNode }) {
  const [answers, setAnswers] = useState<CheckAnswer[]>(() => CHECK.questions.map(() => null))
  const list = useRef<HTMLDivElement>(null)

  // The radios are the record, so answers given before React was ready, or restored by the browser, count too.
  const read = () => {
    setAnswers(CHECK.questions.map((_, i) => (list.current?.querySelector<HTMLInputElement>(`input[name="gp-check-${i}"]:checked`)?.value as CheckAnswer) ?? null))
  }
  useEffect(read, [])

  const result = checkResult(answers)
  return (
    <div className={styles.check}>
      <div ref={list}>
        {CHECK.questions.map(({ question }, i) => (
          <div key={question} role="radiogroup" aria-labelledby={`gp-check-${i}`} className={styles.checkRow}>
            <p id={`gp-check-${i}`}>{question}</p>
            <div className={styles.answers}>
              {(['Yes', 'No'] as const).map((answer) => (
                <label key={answer} data-answer={answer}>
                  <input type="radio" name={`gp-check-${i}`} value={answer} onChange={read} />
                  <span>{answer}</span>
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className={styles.result}>
        <div aria-hidden="true" className={styles.dots}>{answers.map((answer, i) => <span key={i} data-answer={answer ?? undefined} />)}</div>
        <div role="status">
          <p key={result.title} className={styles.resultTitle}>{result.title}</p>
          {result.doubts.length > 0 && (
            <ul className={styles.doubts}>{result.doubts.map((doubt) => <li key={doubt}>{doubt}</li>)}</ul>
          )}
          <p className={styles.resultText}>{result.text}</p>
        </div>
        {children}
        <p className={styles.resultNote}>{CHECK.note}</p>
      </div>
    </div>
  )
}
