import { GROWTH_PROGRAMME } from '@/lib/growth-programme/settings'

const AWNING = [0, 1, 2, 3, 4, 5]

/** The hero drawing: a shop for 2027 with its places on the door. Decorative (the heading says the same), still, brand colours only. */
export function StorefrontVisual({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 480 400" aria-hidden="true" focusable="false" className={className} fontFamily="var(--hb-font-display)" fontWeight="700" textAnchor="middle">
      <circle cx="352" cy="128" r="104" fill="var(--hb-electric)" fillOpacity="0.55" />
      <rect x="20" y="376" width="440" height="16" rx="4" fill="var(--hb-deep-navy)" />
      {/* Shop front and sign */}
      <rect x="64" y="56" width="352" height="320" fill="var(--hb-cloud)" />
      <rect x="380" y="56" width="36" height="320" fill="var(--hb-ice)" />
      <rect x="52" y="40" width="376" height="18" rx="4" fill="var(--hb-deep-navy)" />
      <text x="222" y="101" fontSize="34" letterSpacing="-0.5" fill="var(--hb-night)">2027</text>
      {/* Window */}
      <rect x="84" y="200" width="188" height="140" rx="4" fill="var(--hb-night)" />
      <rect x="92" y="208" width="172" height="124" fill="var(--hb-mist)" />
      <rect x="92" y="316" width="172" height="16" fill="var(--hb-blue)" />
      <path d="M112 262h24v54h-24z M119 248h10v14h-10z" fill="var(--hb-blue)" />
      <path d="M112 280h24v16h-24z" fill="var(--hb-white)" />
      <rect x="156" y="276" width="34" height="40" rx="3" fill="var(--hb-orange)" />
      <path d="M156 288h34" stroke="var(--hb-white)" strokeWidth="4" />
      <path d="M208 270h40v46h-40z" fill="var(--hb-white)" />
      <path d="M218 276v-8a10 10 0 0 1 20 0v8" fill="none" stroke="var(--hb-night)" strokeWidth="4" strokeLinecap="round" />
      <circle cx="228" cy="296" r="6" fill="var(--hb-electric)" />
      {/* Door */}
      <rect x="292" y="196" width="88" height="180" rx="4" fill="var(--hb-night)" />
      <rect x="300" y="204" width="72" height="172" fill="var(--hb-blue)" />
      <rect x="312" y="216" width="48" height="112" rx="2" fill="var(--hb-ice)" />
      <circle cx="362" cy="344" r="4" fill="var(--hb-orange)" />
      {GROWTH_PROGRAMME.applicationsOpen && (
        <>
          <path d="M306 246 336 224 366 246" fill="none" stroke="var(--hb-night)" strokeWidth="3" strokeLinejoin="round" />
          <rect x="296" y="244" width="80" height="54" rx="8" fill="var(--hb-white)" stroke="var(--hb-night)" strokeWidth="3" />
          <text x="336" y="268" fontSize="22" fill="var(--hb-blue)">{GROWTH_PROGRAMME.places}</text>
          <text x="336" y="288" fontSize="15" fill="var(--hb-night)">places</text>
        </>
      )}
      {/* Awning */}
      {AWNING.map((i) => (
        <path key={i} d={`M${64 + i * 58.67} 120h58.67L${40 + (i + 1) * 66.67} 176a33.33 28 0 0 1-66.67 0z`} fill={i % 2 ? 'var(--hb-white)' : 'var(--hb-orange)'} />
      ))}
    </svg>
  )
}
