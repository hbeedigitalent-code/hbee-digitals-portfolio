// Offline checks for the reversible scroll-progress foundation and the homepage scenes. No browser, network or data.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const root = path.resolve(__dirname, '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
function loadTs(file) {
  const mod = { exports: {} }
  const code = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  vm.runInNewContext(code, { module: mod, exports: mod.exports, require: () => ({}) }, { filename: file })
  return mod.exports
}

const m = loadTs('src/components/site/motion/scene-progress.ts')
const range = { anchor: 'center', from: 0.85, to: 0.35 }
const scene = { docTop: 2000, height: 400 }
const at = (scrollY, r = range, extra = {}) => m.sceneProgress(scene, { scrollY, viewportHeight: 1000, ...extra }, r)

// ── Normalised, clamped, snapped ──
// anchor (scene centre = docTop + 200 = 2200); p = 0 when centre is at 850px of the viewport, 1 at 350px.
assert.equal(at(0), 0, 'far above: exactly 0')
assert.equal(at(1350), 0, 'centre at 850px: start of range')
assert.equal(at(1850), 1, 'centre at 350px: end of range')
assert.equal(at(5000), 1, 'far past: exactly 1 (settled, never > 1)')
const mid = at(1600)
assert.ok(mid > 0.45 && mid < 0.55, 'halfway is about 0.5, got ' + mid)
// ── Reversible: a pure function of scroll offset, so down and back up trace the same path ──
const down = [], up = []
for (let y = 1300; y <= 1900; y += 25) down.push(at(y))
for (let y = 1900; y >= 1300; y -= 25) up.push(at(y))
assert.deepEqual(down, up.slice().reverse(), 'scrolling back retraces the same progress values')
assert.ok(down.every((v, i) => i === 0 || v >= down[i - 1]), 'monotonic while scrolling down')
// ── Snap zones: resting states are exact ──
assert.equal(m.snapProgress(0.019), 0); assert.equal(m.snapProgress(0.981), 1); assert.equal(m.snapProgress(0.5), 0.5)
// ── Anti-jitter ──
assert.equal(m.shouldWriteProgress(0.5, 0.501), false, 'sub-epsilon change is not written')
assert.equal(m.shouldWriteProgress(0.5, 0.51), true)
assert.equal(m.shouldWriteProgress(0.999, 1), true, 'reaching an end state always writes')
assert.equal(m.shouldWriteProgress(null, 0.3), true)
assert.equal(m.shouldWriteProgress(1, 1), false)
assert.equal(m.formatProgress(0), '0'); assert.equal(m.formatProgress(1), '1'); assert.equal(m.formatProgress(0.12345), '0.123')
// ── Anchors and the short-last-scene guarantee ──
assert.equal(m.rawSceneProgress({ docTop: 1000, height: 300 }, { scrollY: 0, viewportHeight: 1000 }, { anchor: 'top', from: 1, to: 0.5 }), 0)
const footer = { docTop: 3000, height: 200 }
const lastRange = { anchor: 'top', from: 0.98, to: 0.5, settleAtEnd: true }
const endScroll = { scrollY: 3200 - 1000 + 0, viewportHeight: 1000, documentHeight: 3200 }
assert.ok(m.rawSceneProgress(footer, { ...endScroll, documentHeight: 99999 }, lastRange) < 1, 'without reaching the end it is still partial')
assert.equal(m.sceneProgress(footer, endScroll, lastRange), 1, 'a scene too short to reach its range still settles at the page end')

// ── Pinned scenes: progress is the share of the extra height already scrolled, exact and never snapped ──
const pinned = (scrollY, viewportHeight = 1000) => m.sceneProgress({ docTop: 2000, height: 3000 }, { scrollY, viewportHeight }, { anchor: 'pin' })
assert.equal(pinned(0), 0); assert.equal(pinned(2000), 0, 'starts when the section reaches the top'); assert.equal(pinned(3000), 0.5)
assert.equal(pinned(4000), 1, 'ends as the section releases'); assert.equal(pinned(9000), 1)
assert.equal(pinned(2010), 0.005, 'no snap zone: the row never jumps')
assert.ok([0, 1].includes(m.sceneProgress({ docTop: 0, height: 500 }, { scrollY: 0, viewportHeight: 1000 }, { anchor: 'pin' })), 'a section shorter than the screen gives an end state, not NaN')
assert.equal(m.shouldWriteProgress(0.5, 0.5005, m.PIN_EPSILON), true, 'fine steps: one pixel of scroll still moves the row')
assert.equal(m.formatProgress(0.12345, 4), '0.1235')

// ── Controller / component wiring ──
const controller = read('src/components/site/motion/scene-controller.ts')
assert.match(controller, /addEventListener\('scroll', schedule, \{ passive: true \}\)/, 'one passive scroll listener')
assert.match(controller, /requestAnimationFrame/); assert.match(controller, /IntersectionObserver/); assert.match(controller, /ResizeObserver/)
const frameBody = controller.slice(controller.indexOf('function tick()'), controller.indexOf('function schedule()'))
assert.doesNotMatch(frameBody, /getBoundingClientRect|offsetTop|offsetHeight|clientHeight/, 'no layout reads inside the frame')
assert.ok(controller.indexOf('function measure(') > -1 && /getBoundingClientRect/.test(controller.slice(controller.indexOf('function measure('), controller.indexOf('function measureViewport'))), 'bounds are measured once, off the frame path')
assert.match(controller, /reducedMotion\(\) \|\| typeof IntersectionObserver === 'undefined'[\s\S]{0,120}data-scene-static[\s\S]{0,40}return \(\) => \{\}/, 'reduced motion registers nothing and starts no listeners')
assert.match(controller, /function onPreference[\s\S]{0,200}release/, 'switching to reduced motion mid-session releases scenes')
assert.doesNotMatch(controller, /smooth-?scroll|lenis|gsap|framer/i, 'no global smooth-scroll or animation library')
const scenes = read('src/components/site/motion/SiteScene.tsx')
assert.match(scenes, /registerScene/); assert.match(scenes, /data-scene=\{disabled \? undefined : ''\}/, 'a disabled scene has no scene attribute, so no hidden start state')
const tokens = read('src/styles/site-tokens.css')
const sceneCss = tokens.slice(tokens.indexOf('/* ── Scenes: reversible'))
assert.match(sceneCss, /\[data-scene\] \{\s*--hb-p: 1;/, 'default (no JS / unhydrated) is the complete state')
assert.match(sceneCss, /\[data-motion-ready\] \[data-scene\] \{\s*--hb-p: 0;/, 'start state only behind the pre-paint gate')
assert.match(sceneCss, /prefers-reduced-motion: reduce\) \{\s*\[data-surface='site'\] \[data-scene\] \{ --hb-p: 1 !important/, 'reduced motion forces the final state')
assert.match(sceneCss, /\[data-scene-static\] \{ --hb-p: 1 !important/)
assert.match(sceneCss, /will-change: transform, opacity/); assert.match(sceneCss, /\[data-scene-active\]/, 'will-change only while a scene is active')
assert.doesNotMatch(sceneCss, /transition\s*:/, 'no CSS transition fights the scroll-linked values')
assert.match(sceneCss, /--hb-depth-blur: 0px/, 'blur is removed below desktop')

// ── Sideways sequences (SiteJourney) ──
const journey = read('src/components/site/motion/SiteJourney.tsx')
assert.match(journey, /<SiteScene anchor="pin"/, 'driven by the shared controller')
assert.doesNotMatch(journey, /preventDefault|stopPropagation|passive: false|addEventListener\('scroll|overflow = |requestAnimationFrame/, 'nothing intercepts the wheel, touch or keys')
assert.match(journey, /addEventListener\(type, onInput, \{ passive: true \}\)/, 'input is only noticed, to leave the visitor in control')
assert.doesNotMatch(journey, /\bskip\b|progress\}|styles\.(bar|names|signal|end)\b|>\s*Skip/i, 'no Skip link and no progress line or marker (owner decision, December 2026)')
assert.match(journey, /matches\(':focus-visible'\)\) bringIntoView/, 'keyboard focus brings its panel into view')
assert.match(journey, /scene\.offsetHeight - pane\.offsetHeight/, 'focus and hash links use the sticky pane, not the window, so a phone address bar cannot offset them')
assert.match(controller, /scene\.pane = scene\.range\.anchor === 'pin' \?[^\n]*offsetHeight/, 'progress is measured the same way'); assert.match(controller, /viewportHeight: scene\.pane \|\| viewportHeight/)
assert.match(journey, /rootMargin: '100% 0px'/, 'pictures in the row load one screen ahead')
const journeyCss = read('src/components/site/motion/site-journey.module.css').replace(/\r/g, '')
const stickyRules = journeyCss.split('\n').filter((line) => /position: sticky|translate3d\(min|100svh \+/.test(line))
assert.ok(stickyRules.length >= 3 && stickyRules.every((line) => line.includes(":is([data-surface='site'][data-motion-ready] *, [data-late])")), 'pinned only while scripts run: from the start, or after a slow start')
const pinnedQueries = journeyCss.match(/@media[^{]*\{(?=\s*\.journey[^\n]*data-late)/g)
assert.equal(pinnedQueries.length, 4, 'shared, tablet and desktop, phone, two rows')
assert.match(pinnedQueries[0], /\(min-width: 768px\)[^,]*, \(max-width: 767px\) and \(min-height: 500px\) and \(orientation: portrait\)/, 'phones are pinned too: a normal vertical swipe moves the row')
assert.doesNotMatch(journeyCss, /overflow-x: auto|scroll-snap|\.(skip|progress|bar|names|signal|end)\b/, 'no sideways swipe row, Skip link or progress line')
// Two rows, one progress: the second is the exact reverse of the first, and nothing is duplicated.
assert.match(journeyCss, /\.panel \{ width: auto;[^}]*translate3d\(calc\(var\(--q\) \* min\(0px, 100cqw - var\(--row\)\)\), 0, 0\)/)
assert.match(journeyCss, /\.panel:nth-child\(even\) \{ transform: translate3d\(calc\(\(1 - var\(--q\)\) \* min\(0px, 100cqw - var\(--row\)\)\), 0, 0\)/)
assert.equal((journey.match(/panels\.map/g) || []).length, 1, 'each panel is rendered once'); assert.match(journey, /% 2 \? 1 - along : along/, 'keyboard focus follows the direction of its row')
for (const query of pinnedQueries) assert.match(query, /prefers-reduced-motion: no-preference/, 'and only when motion is allowed')
assert.match(journeyCss, /min-height: 580px/, 'and only when the window is tall enough')
// A slow start: the three-second safety net stays, and a section starts late only while it is wholly below the screen.
assert.match(read('src/components/site/motion/SiteMotionScript.tsx'), /if\(!r\.hasAttribute\('data-motion-live'\)\)r\.removeAttribute\('data-motion-ready'\);\},3000\)/, 'content still shows after three seconds without scripts')
{
  const late = journey.slice(journey.indexOf('/* A slow start.'), journey.indexOf('/** Scrolls the page to where'))
  assert.match(late, /matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches\) return/, 'never with reduced motion')
  assert.match(late, /if \(entry\.isIntersecting \|\| entry\.boundingClientRect\.top <= 0\) return\s+node\.setAttribute\('data-late', ''\)/, 'nothing on screen or above it ever changes layout')
  assert.match(late, /if \(view \|\| surface\.hasAttribute\('data-motion-ready'\)\) return/, 'a normal start is left alone')
}
assert.doesNotMatch(journeyCss, /animation|transition|\b(left|margin-left): [^;]*var\(--q/, 'movement is transform only, with no loop')
assert.doesNotMatch(read('src/components/site/services/services-journey.module.css'), /:global\(\[data-motion-ready\]\)/, 'the service cards keep their pinned layout after a slow start'); for (const [file, count] of [['home/HomeGrowthSystem', 1], ['home/HomeCapabilities', 1], ['home/HomeSelectedWork', 1], ['services/ServicesCapabilitySystem', 1], ['how-we-work/HowWeWorkSections', 1]]) assert.equal((read(`src/components/site/${file}.tsx`).match(/<SiteJourney/g) || []).length, count, file)

// ── Growth System rail ──
const growth = read('src/components/site/home/HomeGrowthSystem.tsx')
assert.match(growth, /<SiteJourney[\s\S]*?as="ol"\s+rail\s/, 'the five stages are ordered and share one rail'); assert.doesNotMatch(growth, /data-motion="(rail|step)"/, 'one-shot rail/step reveals replaced')
assert.match(growth, /STAGES\.map/)
assert.match(journeyCss, /\.rail \{ display: none/); assert.doesNotMatch(growth, /signal=|skip=/, 'the rail joins the stages; it does not mark progress')
// ── Signature Problem field ──
const field = read('src/components/site/home/HomeModuleField.tsx')
for (const key of ['brand', 'experience', 'technology', 'creative', 'discovery', 'growth']) assert.ok(field.includes(`key: '${key}'`), `field keeps ${key}`)
assert.match(field, /\/brand\/modules\/\$\{m\.key\}\.webp/, 'the six real module images are used')
assert.doesNotMatch(field, /hbee-system\.webp/, 'does not imitate the baked Hero artwork')
assert.match(field, /HbeeModuleGlyph/, 'central glyph preserved')
assert.match(field, /<SiteScene as="figure" anchor="center" from=\{0\.8\} to=\{0\.46\} compact=\{\{ from: 0\.85, to: 0\.45 \}\}/, 'reversible scene wiring')
assert.equal((field.match(/soft: true/g) || []).length, 2, 'only two back layers are blurred')
assert.match(field, /data-layer=""[\s\S]{0,80}styles\.item|className=\{cn\(styles\.item/, 'modules are scene layers')
assert.doesNotMatch(field, /SiteReveal/, 'one-shot reveal replaced by the scene')
assert.doesNotMatch(field, /Clarity|Confidence|Decision|Capacity/, 'Conditions words are deliberately left out (they are listed in the next section)')
const modulesCss = read('src/components/site/home/home-modules.module.css')
assert.match(modulesCss, /\.item \{[\s\S]*?translate3d\(calc\(var\(--tx, 0\) \* var\(--k, 1\) \* 1%\)/, 'scattered → ring is transform driven by progress')
assert.doesNotMatch(modulesCss.slice(modulesCss.indexOf('.item {'), modulesCss.indexOf('@keyframes drift')), /transition\s*:/, 'no transition fights the scroll')
assert.doesNotMatch(modulesCss.slice(modulesCss.indexOf('.item {')), /[{;]\s*(top|left|width|height)\s*:[^;]*var\(--k\b/, 'no layout property is animated')
{
  // Phones keep the connected circle: every start and end position is on one oval that fits the stage.
  const phone = modulesCss.slice(modulesCss.indexOf('/* Phones: the same connected circle'))
  assert.match(phone, /\.field \{ aspect-ratio: 100 \/ 130/); assert.doesNotMatch(phone, /grid-template|position: static|\.fieldGlyph \{ display: none/, 'not a list of cards, and the centre stays')
  assert.match(phone, /\.linesPhone \{ position: absolute; inset: 0; display: block/, 'its spokes and ring are drawn')
  const [, h, cy, rx, ry, w] = field.match(/PHONE = \{ h: (\d+), cy: (\d+), rx: ([\d.]+), ry: (\d+), w: (\d+)/).map(Number)
  assert.ok(50 - rx * Math.cos(Math.PI / 6) - w / 2 >= 0 && cy - ry - w / 2 >= 0 && cy + ry + w / 2 <= h, 'the finished ring is inside its stage'); assert.ok(w >= 30, 'and its modules stay readable')
}
assert.doesNotMatch(modulesCss.slice(modulesCss.indexOf('@media (max-width: 767px)')), /blur\(/, 'no blur on mobile')
assert.match(modulesCss, /--amp: calc\(var\(--amp0, 0px\) \* \(1 - var\(--k, 1\)\)\)/, 'ambient drift settles to still when connected')
const problem = read('src/components/site/home/HomeProblem.tsx')
assert.match(problem, /HomeModuleField/); assert.match(problem, /SYMPTOMS\.map/, 'problem copy and symptoms unchanged')
// Hero untouched by this phase.
for (const file of ['HomeHero.tsx', 'HomeHeroSystem.tsx']) assert.doesNotMatch(read('src/components/site/home/' + file), /SiteScene|data-layer|--hb-p/, file + ' is untouched')

// ── Footer: wave, watermark and signature in one decorative layer (owner-approved motion) ──
const footerSrc = read('src/components/site/layout/SiteFooter.tsx')
assert.match(footerSrc, /<footer data-tone="night"/, 'semantic footer remains'); assert.match(footerSrc, /<FooterCrest \/>/, 'the shared edge renders on every public page')
assert.match(footerSrc, /<details key=\{column\.title\}>/, 'phone groups are native accordions')
assert.match(footerSrc, /aria-label="Legal"/)
assert.doesNotMatch(footerSrc, /SiteScene|data-layer|FooterMotion/, 'the content itself never moves')
for (const gone of ['FooterMotion.tsx', 'footer-motion-mode.ts']) assert.ok(!fs.existsSync(path.join(root, 'src/components/site/layout', gone)), gone + ' is removed')
const crestSrc = read('src/components/site/layout/FooterCrest.tsx')
assert.doesNotMatch(crestSrc, /use client|<animate|<canvas|webgl/i, 'a plain drawing, moved by CSS')
assert.equal((crestSrc.match(/<path /g) || []).length, 3, 'a swell, an orange ribbon and the footer blue')
const decorSrc = read('src/components/site/layout/FooterDecor.tsx')
assert.match(decorSrc, /className=\{styles\.decor\} aria-hidden="true"/, 'all decoration is hidden from assistive technology'); assert.match(decorSrc, /alt=""/)
assert.match(decorSrc, /SiteScene/, 'scroll movement uses the shared controller'); assert.doesNotMatch(decorSrc, /setInterval|addEventListener\('scroll'/, 'no loop or scroll listener of its own')
assert.match(decorSrc, /prefers-reduced-motion: no-preference/, 'the pointer response also respects reduced motion')
for (const image of ['hbee-mark-light', 'hbee-wordmark-mask']) assert.ok(fs.statSync(path.join(root, 'public/brand', image + '.webp')).size < 40_000, image + ' is a small file')
const fcss = read('src/components/site/layout/site-footer.module.css')
const loops = [...fcss.matchAll(/@keyframes \w+ \{((?:[^{}]*\{[^{}]*\})+)\s*\}/g)]
assert.equal(loops.length, 3); for (const [, body] of loops) assert.doesNotMatch(body.replace(/transform:[^;]*;/g, ''), /[a-z-]+:/, 'ambient loops move transforms only')
assert.match(fcss, /\.decor, \.backdrop \{[^}]*pointer-events: none/, 'decoration never takes a click')
assert.match(fcss, /:not\(\[data-scene-active\]\)[^{]*\{ animation-play-state: paused; \}/, 'loops pause off-screen')
assert.match(fcss, /--signature-inset: max\(0px, 5\.5rem - max\(var\(--hb-gutter\), \(100vw - var\(--hb-container\)\) \/ 2\)\)/, 'the signature leaves room for the back-to-top button')
const still = fcss.slice(fcss.indexOf('(prefers-reduced-motion: reduce)'))
assert.match(still, /\.crestLayer, \.mark, \.word::after \{ animation: none; \}/); assert.match(still, /\.lean \{ transform: none; transition: none; \}/)
const hidden = loadTs('src/components/site/layout/footer-cta.ts').footerBookingHidden
// The homepage closes with its own booking button since the 2027 refinement.
for (const p of ['/', '/book-a-call', '/contact', '/contact/', '/services', '/services/digital-systems', '/growth-review/received']) assert.equal(hidden(p), true, p)
for (const p of [null, '/about', '/work', '/insights/a', '/growth-review', '/services-x', '/privacy']) assert.equal(hidden(p), false, String(p))

console.log('PASS: motion scenes foundation + Growth System rail + Problem field + footer motion')
