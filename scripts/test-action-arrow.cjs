// Offline coverage for the shared directional arrow (SiteActionArrow) and the buttons that use it.
//
// Run: node scripts/test-action-arrow.cjs
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const React = require('react')
const postcss = require('postcss')
const { renderToStaticMarkup } = require('react-dom/server')

const root = path.resolve(__dirname, '..')
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8')
const P = 'src/components/site/primitives/'
const cache = new Map()
function load(rel) {
  if (cache.has(rel)) return cache.get(rel).exports
  const mod = { exports: {} }
  cache.set(rel, mod)
  const req = (name) => {
    if (name.endsWith('.css')) return { __esModule: true, default: { arrow: 'arrow', forward: 'forward' } }
    if (name === 'next/link') return { __esModule: true, default: ({ children, ...props }) => React.createElement('a', props, children) }
    if (name === '@/lib/cn') return load('src/lib/cn.ts')
    if (name === './SiteIcons') return load(`${P}SiteIcons.tsx`)
    return require(name)
  }
  const code = ts.transpileModule(read(rel), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
  new Function('module', 'exports', 'require', code)(mod, mod.exports, req)
  return mod.exports
}
const { SiteActionArrow } = load(`${P}SiteIcons.tsx`)
const { SiteButton, SiteLinkArrow } = load(`${P}SiteButton.tsx`)
const html = (type, props, children) => renderToStaticMarkup(React.createElement(type, props, children))
const kind = (markup) => markup.match(/data-action-arrow="(\w+)"/)?.[1]

// 1. The approved artwork: the drawn arrow is arrow-right.svg, and turned 45° it is arrow-diagonal.svg.
const numbers = (svg) => [...svg.matchAll(/(?:x1|y1|x2|y2|points)="([^"]+)"/g)].flatMap((m) => m[1].split(' ').map(Number))
const right = numbers(read('public/svgs/arrow-right.svg'))
const diagonal = numbers(read('public/svgs/arrow-diagonal.svg'))
const drawn = html(SiteActionArrow, {})
assert.deepEqual(numbers(drawn), right, 'the component draws arrow-right.svg')
assert.match(drawn, /viewBox="0 0 24 24"[^>]*stroke="currentColor"[^>]*stroke-width="2"/)
assert.match(drawn, /<svg[^>]*aria-hidden="true"/)
const turn = ([x, y]) => [12 + (x - 12) * Math.SQRT1_2 + (y - 12) * Math.SQRT1_2, 12 - (x - 12) * Math.SQRT1_2 + (y - 12) * Math.SQRT1_2]
for (let i = 0; i < right.length; i += 2) {
  const [x, y] = turn([right[i], right[i + 1]])
  assert.ok(Math.abs(x - diagonal[i]) < 0.1 && Math.abs(y - diagonal[i + 1]) < 0.1, `point ${i / 2} lands on arrow-diagonal.svg`)
}

// 2. Purpose decides the behaviour.
for (const purpose of ['page', 'section', 'next']) assert.equal(kind(html(SiteActionArrow, { purpose })), 'forward', purpose)
for (const purpose of ['submit', 'action']) {
  const markup = html(SiteActionArrow, { purpose })
  assert.equal(kind(markup), 'steady', purpose)
  assert.ok(!/forward/.test(markup), `${purpose} never carries the turning class`)
}

// 3. Buttons work their purpose out, and can be told.
assert.equal(kind(html(SiteButton, { href: '/work', arrow: true }, 'Work')), 'forward')
assert.equal(kind(html(SiteButton, { href: '#apply', arrow: true }, 'Apply')), 'forward')
assert.equal(kind(html(SiteButton, { type: 'submit', arrow: true }, 'Send')), 'steady')
assert.equal(kind(html(SiteButton, { arrow: true, onClick() {} }, 'Show times')), 'steady')
assert.equal(kind(html(SiteButton, { type: 'submit', purpose: 'next', arrow: true }, 'Next')), 'forward')
assert.equal(kind(html(SiteLinkArrow, { href: '/work' }, 'Work')), 'forward')
assert.match(html(SiteLinkArrow, { href: '/work' }, 'See all work'), /<span>See all <span class="whitespace-nowrap">work<span data-action-arrow/, 'the arrow of a text link never wraps away from its last word')
assert.equal(kind(html(SiteButton, { href: '/work' }, 'Work')), undefined, 'no arrow unless asked for')
assert.ok(!/purpose=/.test(html(SiteButton, { purpose: 'next', arrow: true }, 'Next')), 'purpose never reaches the DOM')

// 4. Motion: transform only (no layout change), hover + keyboard + press, up-right on phones and touch, still under reduced motion.
const css = postcss.parse(read(`${P}site-arrow.module.css`))
const rules = []
css.walkRules((rule) => rules.push({ selector: rule.selector.replace(/\s+/g, ' '), media: rule.parent.type === 'atrule' ? rule.parent.params : '', decls: Object.fromEntries(rule.nodes.filter((n) => n.type === 'decl').map((d) => [d.prop, d.value])) }))
const turned = rules.filter((r) => r.decls.transform)
assert.ok(turned.every((r) => r.decls.transform === 'rotate(-45deg)' && r.selector.endsWith('.forward')), 'only the forward arrow turns')
for (const state of [':hover', ':focus-visible', ':active']) assert.ok(turned.some((r) => !r.media && r.selector.includes(state)), state)
assert.ok(turned.some((r) => r.media === '(max-width: 767px), (hover: none)' && r.selector === '.forward'), 'phones and touch start up-right')
assert.ok(rules.some((r) => r.media === '(prefers-reduced-motion: reduce)' && r.decls.transition === 'none'))
assert.match(rules.find((r) => r.selector === '.forward' && !r.media).decls.transition, /^transform /)
assert.ok(rules.filter((r) => r.selector !== '.arrow').every((r) => Object.keys(r.decls).every((p) => ['transform', 'transition'].includes(p))), 'nothing that could move the label')

// 5. One system: no page keeps its own arrow animation, and other directions keep their own icons.
const walk = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : [`${dir}/${d.name}`]))
const site = [...walk('src/components/site'), ...walk('src/app/(site)')]
for (const file of site.filter((f) => /\.(tsx|css)$/.test(f))) assert.doesNotMatch(read(file), /hover[^\s"']*:translate-x|menuActionArrow|:hover svg/, `${file} has its own arrow animation`)
const plain = site.filter((f) => f.endsWith('.tsx') && !f.endsWith('SiteIcons.tsx')).flatMap((f) => (read(f).match(/<SiteArrow\b[^>]*>/g) || []).map((tag) => `${path.basename(f)} ${tag}`))
assert.deepEqual(plain.sort(), [
  'InsightDetail.tsx <SiteArrow size={13} />', // breadcrumb separator
  'WorkDetail.tsx <SiteArrow size={14} className="-rotate-45" />', // opens the live site in a new tab
  'WorkDetail.tsx <SiteArrow size={15} className="-rotate-45" />', // opens the video in a new tab
  'WorkDetail.tsx <SiteArrow size={15} className="rotate-180" />', // back
  'WorkDetail.tsx <SiteArrow size={16} className="-rotate-45" />', // opens the live site in a new tab
  'WorkSections.tsx <SiteArrow size={15} className="-rotate-45" />', // opens the live site in a new tab
].sort())

console.log('PASS: approved artwork, purpose rules, button defaults, motion, reduced motion and one shared system')
