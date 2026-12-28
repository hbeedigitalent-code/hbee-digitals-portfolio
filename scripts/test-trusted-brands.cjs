// Offline behavior checks: no environment, production data, network, or real uploads.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const postcss = require('postcss')
const root = path.resolve(__dirname, '..')
const modules = new Map()
let active, row, failure, uploadFailure, heldUpload
const calls = [], storageCalls = []
const original = { id: 'trust-id', is_active: true, partner_logos: [{ name: 'Sample A', logo: '/a.png', active: true, legacy_note: 'preserved' }, { name: 'Sample B', logo: 'https://example.test/b.svg', active: false }], testimonials: [{ quote: 'Untouched' }], headline: 'Legacy copy', stats: ['Untouched'], cta_text: 'Legacy CTA' }
const clone = value => JSON.parse(JSON.stringify(value))
const client = {
  from(table) {
    assert.equal(table, 'trust_section', 'No testimonials, portfolio, Insights, portal, or other tables')
    const operations = [], query = {}
    for (const op of ['select', 'eq', 'update', 'insert', 'single', 'maybeSingle']) query[op] = (...args) => { operations.push([op, ...args]); return query }
    query.then = (resolve, reject) => Promise.resolve().then(() => {
      calls.push(operations)
      if (failure) { const error = failure; failure = null; return { data: null, error } }
      if (operations.some(op => op[0] === 'eq' && op[1] === 'is_active' && row?.is_active !== op[2])) return { data: null, error: null }
      const update = operations.find(op => ['update', 'insert'].includes(op[0]))
      if (update) {
        if (update[0] === 'insert') row = { id: 'new-trust', ...clone(update[1]) }
        else if (row && operations.some(op => op[0] === 'eq' && op[1] === 'id' && op[2] === row.id)) Object.assign(row, clone(update[1]))
        else return { data: null, error: { message: 'No matching row' } }
      }
      return { data: row ? clone(row) : null, error: null }
    }).then(resolve, reject)
    return query
  },
  storage: { from(bucket) {
    assert.equal(bucket, 'project-images')
    return {
      async upload(key, file, options) { storageCalls.push({ bucket, key, file, options }); if (heldUpload) await heldUpload; return { error: uploadFailure } },
      getPublicUrl(key) { return { data: { publicUrl: 'https://example.test/project-images/' + key } } },
    }
  } },
}
// The mount() harness drives the admin page with these test hooks. Anything rendered outside it (renderToStaticMarkup of the public
// section, which includes small client components) falls through to React's real hooks.
const hooks = { ...React,
  useState(initial) { if (!active) return React.useState(initial); const h = active, i = h.index++; if (!(i in h.state)) h.state[i] = initial; return [h.state[i], value => { h.state[i] = typeof value === 'function' ? value(h.state[i]) : value }] },
  useRef(initial) { if (!active) return React.useRef(initial); const h = active, i = h.index++; return h.state[i] ||= { current: initial } },
  useEffect(fn, deps) { if (!active) return React.useEffect(fn, deps); const h = active, i = h.index++; if (!h.state[i]) { h.state[i] = deps; h.effects.push(fn) } },
}
function load(file) {
  file = path.resolve(root, file)
  if (!path.extname(file)) file = ['.ts', '.tsx'].map(ext => file + ext).find(fs.existsSync)
  if (modules.has(file)) return modules.get(file).exports
  const mod = { exports: {} }; modules.set(file, mod)
  const localRequire = name => {
    if (name === 'react') return hooks
    if (name === '@/lib/supabase') return { supabase: client }
    if (name === 'next/image') return { __esModule: true, default: ({ unoptimized, ...props }) => React.createElement('img', props) }
    if (name.endsWith('.module.css')) return new Proxy({}, { get: (_, key) => key === '__esModule' ? false : String(key) })
    if (name.startsWith('@/')) return load('src/' + name.slice(2))
    if (name.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(file), name)))
    return require(name)
  }
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
  vm.runInNewContext(code, { module: mod, exports: mod.exports, require: localRequire, URL, Uint8Array, crypto: require('node:crypto').webcrypto, console }, { filename: file })
  return mod.exports
}
function nodes(node) { return Array.isArray(node) ? node.flatMap(nodes) : node && typeof node === 'object' ? [node, ...nodes(node.props?.children)] : [] }
function text(node) { return typeof node === 'string' ? node : Array.isArray(node) ? node.map(text).join('') : node?.props ? text(node.props.children) : '' }
function host(Component) { const h = { state: [], index: 0, effects: [], tree: null }; h.render = () => { active = h; h.index = 0; h.tree = Component(); active = null; for (const effect of h.effects.splice(0)) effect(); return h.tree }; return h }
function find(h, predicate) { const found = nodes(h.tree).find(predicate); assert.ok(found, 'Expected UI control'); return found }
function button(h, label) { return find(h, n => n.type === 'button' && text(n) === label) }
function input(h, label, index = 0) { const labels = nodes(h.tree).filter(n => n.type === 'label' && text(n) === label); assert.ok(labels[index], label); return nodes(labels[index]).find(n => n.type === 'input') }
const tick = () => new Promise(resolve => setImmediate(resolve))
async function mount(Component) { const h = host(Component); h.render(); await tick(); h.render(); return h }
const submit = h => find(h, n => n.type === 'form').props.onSubmit({ preventDefault() {} })
const bytesFile = (type, bytes, name = 'logo.bad-extension') => ({ name, type, size: bytes.length, slice() { return { arrayBuffer: async () => Uint8Array.from(bytes).buffer } } })

;(async () => {
  const helpers = load('src/lib/trusted-brands.ts')
  // Existing records read back unchanged except that a missing relationship defaults to 'none' (never a claim).
  assert.deepEqual(clone(helpers.parseTrustLogos(JSON.stringify(original.partner_logos))), original.partner_logos.map(entry => ({ ...entry, relationship: 'none' })))
  assert.equal(helpers.parseTrustLogos([{ name: 'Old', logo: '/old.png' }])[0].active, true)
  assert.throws(() => helpers.parseTrustLogos('broken'))
  assert.throws(() => helpers.parseTrustLogos({}))
  const publicRows = [null, 42, [], { name: '', logo: '/bad.png' }, { name: 'No image' }, { name: 'Bad', logo: 'javascript:alert(1)' }, { name: 'Hidden', logo: '/hidden.png', active: false }, { name: 'Wrong visibility', logo: '/bad.png', active: 'false' }, { name: 'Last', logo: '/last.webp', url: 'https://example.test' }, { name: 'First', logo: 'https://example.test/first.svg' }]
  const brands = helpers.publicTrustBrands({ is_active: true, partner_logos: JSON.stringify(publicRows) })
  assert.deepEqual(clone(brands).map(b => b.name), ['Last', 'First'], 'Stored order remains authoritative')
  assert.equal(brands[0].url, 'https://example.test')
  for (const is_active of [false, null, undefined, 'true']) assert.equal(helpers.publicTrustBrands({ is_active, partner_logos: original.partner_logos }).length, 0)
  for (const raw of ['broken', {}, [], null]) assert.equal(helpers.publicTrustBrands({ is_active: true, partner_logos: raw }).length, 0)
  for (const url of ['//evil.test/x', '/\\evil', 'data:image/svg+xml,abc', 'javascript:bad()', 'https://user:pass@example.test/x', 'https://exa mple.test/x']) assert.equal(helpers.trustLogoUrl(url), undefined)
  assert.equal(helpers.publicTrustBrands({ is_active: true, partner_logos: [{ name: 'Plain', logo: '/plain.png', url: 'javascript:bad()' }] })[0].url, undefined)
  // Media Library fields: backward compatible, relationship defaults to none, never rendered publicly.
  const ASSET = '123e4567-e89b-42d3-a456-426614174000'
  assert.equal(helpers.parseTrustLogos([{ name: 'Old', logo: '/old.png' }])[0].relationship, 'none')
  assert.equal(helpers.parseTrustLogos([{ name: 'Odd', logo: '/o.png', relationship: 'sponsor' }])[0].relationship, 'none', 'unknown relationship falls back to none')
  assert.equal(helpers.parseTrustLogos([{ name: 'Old', logo: '/old.png', relationship_label: 'ignored' }])[0].relationship_label, undefined)
  assert.equal(helpers.parseTrustLogos([{ name: 'C', logo: '/c.png', relationship: 'custom', relationship_label: 'Launch partner' }])[0].relationship_label, 'Launch partner')
  assert.equal(helpers.parseTrustLogos([{ name: 'A', logo: '/a.png', asset_id: 'not-a-uuid' }])[0].asset_id, undefined)
  assert.equal(helpers.parseTrustLogos([{ name: 'A', logo: '/a.png', asset_id: ASSET }])[0].asset_id, ASSET)
  assert.deepEqual([...helpers.TRUST_RELATIONSHIPS], ['none', 'client', 'partner', 'collaborated', 'featured_by', 'custom'])
  const legacyPayload = helpers.trustBrandsPayload(helpers.parseTrustLogos([{ name: 'Legacy', logo: 'https://example.test/l.png' }]), true).partner_logos[0]
  assert.equal(legacyPayload.relationship, 'none'); assert.ok(!('asset_id' in legacyPayload) && !('alt_text' in legacyPayload) && !('relationship_label' in legacyPayload))
  const fullPayload = helpers.trustBrandsPayload([{ name: ' Acme ', logo: '/a.png', active: true, asset_id: ASSET, alt_text: ' Acme wordmark ', relationship: 'client' }], true).partner_logos[0]
  assert.deepEqual(clone(fullPayload), { name: 'Acme', logo: '/a.png', active: true, asset_id: ASSET, alt_text: 'Acme wordmark', relationship: 'client' })
  assert.throws(() => helpers.trustBrandsPayload([{ name: 'X', logo: '/x.png', active: true, relationship: 'custom' }], true), /custom relationship wording/)
  assert.throws(() => helpers.trustBrandsPayload([{ name: 'X', logo: '/x.png', active: true, relationship: 'custom', relationship_label: 'y'.repeat(61) }], true), /custom relationship wording/)
  assert.throws(() => helpers.trustBrandsPayload([{ name: 'X', logo: '/x.png', active: true, relationship: 'bogus' }], true), /valid relationship/)
  assert.throws(() => helpers.trustBrandsPayload([{ name: 'X', logo: '/x.png', active: true, asset_id: 'nope' }], true), /Media Library asset/)
  assert.equal(helpers.trustBrandsPayload([{ name: 'X', logo: '/x.png', active: true, relationship: 'client', relationship_label: 'stale' }], true).partner_logos[0].relationship_label, undefined, 'stale custom label is dropped')
  const publicWithMeta = helpers.publicTrustBrands({ is_active: true, partner_logos: [{ name: 'Acme', logo: '/a.png', relationship: 'client', relationship_label: 'x', asset_id: ASSET, alt_text: '<b>Acme</b> wordmark' }, { name: 'Plain', logo: '/p.png', relationship: 'partner' }] })
  assert.deepEqual(clone(publicWithMeta[0]), { name: 'Acme', logo: '/a.png', alt: 'Acme wordmark' }, 'public output carries no relationship or asset id')
  assert.deepEqual(clone(publicWithMeta[1]), { name: 'Plain', logo: '/p.png' }, 'legacy rows are unchanged publicly')
  assert.ok(publicWithMeta.every(brand => !('relationship' in brand) && !('relationship_label' in brand) && !('asset_id' in brand)))
  assert.deepEqual(clone(helpers.trustLogoUpload({ type: 'image/jpeg', size: 20 }, 'abc')), { bucket: 'project-images', path: 'trust-logos/abc.jpg' })
  for (const file of [{ type: 'image/svg+xml', size: 10 }, { type: 'image/png', size: 0 }, { type: 'image/png', size: 5242881 }]) assert.throws(() => helpers.trustLogoUpload(file, 'abc'))
  const png = [137,80,78,71,13,10,26,10,0,0,0,0]
  helpers.verifyTrustLogoBytes(Uint8Array.from(png).buffer, 'image/png')
  helpers.verifyTrustLogoBytes(Uint8Array.from([255,216,255]).buffer, 'image/jpeg')
  helpers.verifyTrustLogoBytes(Uint8Array.from([82,73,70,70,0,0,0,0,87,69,66,80]).buffer, 'image/webp')
  assert.throws(() => helpers.verifyTrustLogoBytes(Uint8Array.from([60,115,118,103]).buffer, 'image/png'))

  const { getHomepageBrands } = load('src/lib/site/trusted-brands-data.ts')
  row = clone(original); assert.equal((await getHomepageBrands()).length, 1)
  assert.ok(calls.at(-1).some(op => op[0] === 'select' && op[1] === 'partner_logos,is_active'))
  row.is_active = false; assert.equal((await getHomepageBrands()).length, 0)
  row = null; assert.equal((await getHomepageBrands()).length, 0)
  failure = { message: 'Denied' }; assert.equal((await getHomepageBrands()).length, 0)
  const { HomeTrustedBrands, TRUST_SEQUENCE_MIN } = load('src/components/site/home/HomeTrustedBrands.tsx')
  assert.equal(HomeTrustedBrands({ brands: [] }), null)
  // Logos are optimised images (next/image) since the 2027 refinement; a logo is any element that carries a src.
  const logos = tree => nodes(tree).filter(n => n.props?.src)
  const staticTree = HomeTrustedBrands({ brands })
  assert.equal(logos(staticTree).length, TRUST_SEQUENCE_MIN * 2)
  assert.equal(nodes(staticTree).filter(n => n.type === 'a').length, 1)
  assert.equal(nodes(staticTree).filter(n => n.type === 'input').length, 1)
  assert.equal(logos(staticTree).filter(n => n.props.alt).length, brands.length)
  assert.ok(text(staticTree).includes('Selected brands we’ve supported'))
  const many = Array.from({ length: TRUST_SEQUENCE_MIN }, (_, index) => ({ name: 'Fixture ' + index, logo: '/fixture-' + index + '.png', ...(index === 0 ? { url: 'https://example.test' } : {}) }))
  const movingTree = HomeTrustedBrands({ brands: many })
  assert.equal(logos(movingTree).length, TRUST_SEQUENCE_MIN * 2)
  assert.equal(nodes(movingTree).filter(n => n.type === 'a').length, 1, 'Copies contain no duplicate links or tab stops')
  const duplicate = nodes(movingTree).find(n => n.props?.className === 'duplicate')
  assert.equal(duplicate.props['aria-hidden'], 'true')
  assert.ok(logos(duplicate).every(n => n.props.alt === ''))
  assert.ok(logos(movingTree).filter(n => n.props.alt).every(n => n.props.alt.startsWith('Fixture')))
  assert.ok(renderToStaticMarkup(React.createElement(HomeTrustedBrands, { brands: [{ name: 'Acme', logo: '/a.png', alt: 'Acme wordmark' }] })).includes('alt="Acme wordmark"'), 'stored logo description is used as alt text')
  assert.ok(renderToStaticMarkup(React.createElement(HomeTrustedBrands, { brands: [{ name: 'Acme', logo: '/a.png' }] })).includes('alt="Acme"'), 'legacy rows keep the brand name as alt')
  const rendered = renderToStaticMarkup(React.createElement(HomeTrustedBrands, { brands: many }))
  assert.match(rendered, /type="checkbox"/); assert.match(rendered, /for="pause-trusted-brands"/)
  // Phase 1: the pause control stays in the DOM (keyboard + assistive tech, works without JS) but is never visible unless focused.
  const trustCss = fs.readFileSync(path.join(root, 'src/components/site/home/trusted-brands.module.css'), 'utf8')
  const motionBlock = trustCss.slice(trustCss.indexOf('@media (prefers-reduced-motion: no-preference)'))
  assert.match(motionBlock, /\.pause, \.pauseLabel \{[^}]*clip-path: inset\(50%\)[^}]*width: 1px; height: 1px/, 'pause control is visually hidden by default')
  assert.match(motionBlock, /\.pause:focus-visible \+ \.pauseLabel \{[^}]*clip-path: none/, 'and revealed only on keyboard focus')
  assert.ok(!/\.pauseLabel \{[^}]*display: inline[^}]*\}/.test(motionBlock.replace(/\.pause:focus-visible \+ \.pauseLabel \{[^}]*\}/, '')), 'no permanently visible pause label')
  assert.match(rendered, /Pause logo motion/); assert.match(rendered, /id="pause-trusted-brands"/)
  assert.match(rendered, /role="region"[^>]*aria-label="Brand logos"[^>]*tabindex="0"|tabindex="0"[^>]*role="region"/i, 'scrollable strip is keyboard reachable')
  assert.ok(rendered.indexOf('pause-trusted-brands') < rendered.indexOf('data-marquee-viewport'), 'the pause control is the first tab stop in the section')
  // Keyboard focus never resets or hides the track.
  assert.ok(!/focus-within[^{]*\{[^}]*animation:\s*none/.test(trustCss), 'focus-within no longer sets animation: none')
  assert.ok(!/(\.duplicate|\.copy)[^{]*\{[^}]*display:\s*none/.test(motionBlock), 'focus never hides the duplicate group')
  assert.match(motionBlock, /\.marquee:hover \.track, \.marquee:focus-within \.track, \.pause:checked ~ \.viewport \.track \{ animation-play-state: paused; \}/)
  const guard = fs.readFileSync(path.join(root, 'src/components/site/home/MarqueeFocusGuard.tsx'), 'utf8')
  assert.ok(!/currentTime\s*=\s*0\b|animation\s*=\s*['"]none|cancel\(\)|\.style\.animation/.test(guard), 'the focus guard never restarts or cancels the animation')
  assert.match(guard, /box\.left >= view\.left && box\.right <= view\.right\) return/, 'a link that is already visible is never moved')
  // Constant visual speed and a stable loop.
  assert.match(motionBlock, /\.track \{ animation-duration: calc\(var\(--trust-duration, 80s\) \* 0\.66\); \}/, 'phone slots are shorter, so the duration scales to keep the same px/s')
  assert.match(motionBlock, /\.viewport \{ overflow-x: clip; \}/, 'motion mode clips rather than scrolls, so nothing can offset the strip')
  assert.ok(rendered.includes('loading="eager"') && !rendered.includes('loading="lazy"'), 'logos in a moving strip are eager (no pop-in)')
  assert.match(rendered, /data-motion="soft"/, 'the heading and strip reveal as a group (never per logo)')
  assert.ok(!/data-motion/.test(rendered.slice(rendered.indexOf('<li'))), 'individual logos are not animated')
  assert.ok(!rendered.includes('<script'), 'SSR presentation and native pause require no JS')
  assert.ok(!/Shopify|Google|BigCommerce|WooCommerce|Magento|Salesforce/.test(rendered))
  const css = postcss.parse(fs.readFileSync(path.join(root, 'src/components/site/home/trusted-brands.module.css'), 'utf8'))
  const declarations = []; css.walkDecls(d => declarations.push(d))
  assert.ok(declarations.some(d => d.prop === 'object-fit' && d.value === 'contain'))
  assert.ok(!declarations.some(d => d.prop === 'filter'), 'No forced grayscale or inversion')
  for (const declaration of declarations.filter(d => d.prop === 'animation')) {
    assert.equal(declaration.parent.parent.name, 'media')
    assert.equal(declaration.parent.parent.params, '(prefers-reduced-motion: no-preference)', 'Reduced-motion defaults to static wrapping')
    if (declaration.parent.selector.includes(':focus-within')) assert.equal(declaration.value, 'none')
    else assert.equal(declaration.value, 'trust-travel var(--trust-duration, 80s) linear infinite')
  }
  assert.ok(declarations.some(d => d.prop === 'display' && d.value === 'none' && d.parent.selector.includes('.duplicate') && d.parent.parent.type === 'root'))
  assert.ok(declarations.some(d => d.prop === 'animation-play-state' && d.value === 'paused' && [':hover', ':focus-within', ':checked'].every(value => d.parent.selector.includes(value))))
  assert.ok(declarations.some(d => d.prop === 'flex-wrap' && d.value === 'nowrap' && d.parent.parent.type === 'root'))
  assert.ok(!declarations.some(d => d.prop === 'flex-wrap' && d.value === 'wrap'), 'Mobile and reduced motion must remain one row')
  for (const count of [1, 2, 3, 5, 9]) {
    const originals = Array.from({ length: count }, (_, index) => ({ name: `Stored ${index}`, logo: `/stored-${index}.png`, url: 'https://example.test' }))
    const tree = HomeTrustedBrands({ brands: originals })
    assert.equal(nodes(tree).filter(n => n.type === 'a').length, count, 'Only original sequence links are interactive')
    assert.deepEqual(logos(tree).filter(n => n.props.alt).map(n => n.props.alt), originals.map(b => b.name), 'Accessible original order is preserved')
    const repeated = nodes(tree).filter(n => n.type === 'li' && n.props['aria-hidden'])
    assert.ok(repeated.length >= TRUST_SEQUENCE_MIN)
    assert.ok(repeated.every(n => !nodes(n).some(child => child.type === 'a')), 'No repeat has a focusable link')
  }
  const homepage = fs.readFileSync(path.join(root, 'src/app/(site)/page.tsx'), 'utf8')
  assert.ok(homepage.indexOf('<HomeBridge />') < homepage.indexOf('<HomeTrustedBrands brands={brands} />'))
  assert.ok(homepage.indexOf('<HomeTrustedBrands brands={brands} />') < homepage.indexOf('<HomeProblem />'))
  assert.ok(homepage.includes('getHomepageBrands()')); assert.ok(!homepage.includes('PartnerMarquee'))
  assert.ok(fs.readFileSync(path.join(root, 'src/components/admin/shell/admin-nav.ts'), 'utf8').includes("{ label: 'Trusted Brands', href: '/admin/trust' }"))

  const Admin = load('src/app/admin/trust/page.tsx').default
  row = clone(original)
  const admin = await mount(Admin)
  assert.ok(!nodes(admin.tree).some(n => n.type === 'textarea'), 'No testimonial/legacy JSON editor')
  assert.equal(input(admin, 'Brand name').props.value, 'Sample A')
  find(admin, n => n.type === 'button' && n.props['aria-label'] === 'Move brand 2 up').props.onClick(); admin.render()
  assert.equal(input(admin, 'Brand name').props.value, 'Sample B')
  input(admin, 'Hidden on website').props.onChange({ target: { checked: true } }); admin.render()
  input(admin, 'Brand website (optional)').props.onChange({ target: { value: 'https://brand.example' } }); admin.render()
  await submit(admin); admin.render()
  assert.equal(row.partner_logos[0].name, 'Sample B'); assert.equal(row.partner_logos[0].active, true)
  assert.equal(row.partner_logos[0].url, 'https://brand.example')
  assert.equal(row.partner_logos[1].legacy_note, 'preserved')
  assert.deepEqual(row.testimonials, original.testimonials); assert.equal(row.headline, original.headline); assert.deepEqual(row.stats, original.stats)
  const payload = calls.at(-1).find(op => op[0] === 'update')[1]
  assert.deepEqual(Object.keys(payload).sort(), ['is_active', 'partner_logos', 'updated_at'])
  input(admin, 'Trust section visible on website').props.onChange({ target: { checked: false } }); admin.render()
  await submit(admin); admin.render(); assert.equal(row.is_active, false)
  assert.equal(helpers.publicTrustBrands(row).length, 0)
  input(admin, 'Trust section visible on website').props.onChange({ target: { checked: true } }); admin.render()
  await submit(admin); admin.render(); assert.equal(row.is_active, true)
  // Media Library integration: no direct file input / storage upload from this page any more.
  assert.ok(!nodes(admin.tree).some(n => n.type === 'input' && n.props.type === 'file'), 'No raw file input on Trusted Brands')
  const pickerEl = () => nodes(admin.tree).find(n => n.props && typeof n.props.onSelect === 'function')
  assert.equal(pickerEl().props.open, false)
  button(admin, 'Replace logo').props.onClick(); admin.render()
  assert.equal(pickerEl().props.open, true); assert.equal(pickerEl().props.initialCategory, 'brand_logo'); assert.equal(pickerEl().props.uploadCategory, 'brand_logo')
  const ASSET_ID = '123e4567-e89b-42d3-a456-426614174000'
  const picked = { id: ASSET_ID, public_url: 'https://example.test/project-images/media/brand-logos/acme.png', title: 'Acme logo file', alt_text: 'Acme wordmark', is_decorative: false }
  pickerEl().props.onSelect(picked); pickerEl().props.onClose(); admin.render()
  assert.equal(pickerEl().props.open, false)
  assert.equal(input(admin, 'Logo URL').props.value, picked.public_url)
  assert.equal(input(admin, 'Logo description (alt text)').props.value, 'Acme wordmark', 'alt text defaults from the library asset')
  await submit(admin); admin.render()
  assert.equal(row.partner_logos[0].logo, picked.public_url); assert.equal(row.partner_logos[0].asset_id, ASSET_ID)
  assert.equal(row.partner_logos[0].alt_text, 'Acme wordmark'); assert.equal(row.partner_logos[0].relationship, 'none', 'selecting a logo never claims a relationship')
  assert.equal(helpers.publicTrustBrands(row)[0].logo, picked.public_url)
  const relationship = () => find(admin, n => n.type === 'select' && nodes(n).some(o => o.type === 'option' && o.props.value === 'featured_by'))
  assert.equal(relationship().props.value, 'none')
  relationship().props.onChange({ target: { value: 'client' } }); admin.render()
  await submit(admin); admin.render(); assert.equal(row.partner_logos[0].relationship, 'client')
  assert.ok(!('relationship' in helpers.publicTrustBrands(row)[0]), 'relationship stays admin-only')
  relationship().props.onChange({ target: { value: 'custom' } }); admin.render()
  const beforeCustom = calls.length; await submit(admin); admin.render()
  assert.equal(calls.length, beforeCustom, 'custom relationship without wording is not saved'); assert.match(text(admin.tree), /custom relationship wording/)
  input(admin, 'Custom wording').props.onChange({ target: { value: 'Launch partner' } }); admin.render()
  await submit(admin); admin.render(); assert.equal(row.partner_logos[0].relationship_label, 'Launch partner')
  relationship().props.onChange({ target: { value: 'none' } }); admin.render()
  await submit(admin); admin.render(); assert.ok(!('relationship_label' in row.partner_logos[0]))
  input(admin, 'Logo URL').props.onChange({ target: { value: 'https://example.test/manual.png' } }); admin.render()
  await submit(admin); admin.render()
  assert.equal(row.partner_logos[0].logo, 'https://example.test/manual.png'); assert.ok(!('asset_id' in row.partner_logos[0]), 'editing the URL clears asset_id')
  assert.equal(storageCalls.length, 0, 'Trusted Brands makes no direct storage upload')
  failure = { message: 'Mock save denied' }; await submit(admin); admin.render(); assert.match(text(admin.tree), /Mock save denied/)
  button(admin, 'Add brand').props.onClick(); admin.render(); const beforeInvalid = calls.length
  await submit(admin); admin.render(); assert.equal(calls.length, beforeInvalid); assert.match(text(admin.tree), /Each brand needs a name/)
  row = { ...clone(original), partner_logos: 'broken' }; const corrupt = await mount(Admin)
  assert.ok(!nodes(corrupt.tree).some(n => n.type === 'form'), 'Corrupt load cannot overwrite stored data')
  row = null; const empty = await mount(Admin); assert.match(text(empty.tree), /No brands yet/)
  await submit(empty); empty.render(); assert.ok(row.id); assert.deepEqual(row.partner_logos, [])
  failure = { message: 'Mock read denied' }; const denied = await mount(Admin); assert.match(text(denied.tree), /Mock read denied/)
  console.log('PASS: trusted brands parsing/order/visibility, server reads/empty states, admin edits/saves/errors, raster uploads/path mapping, static/marquee SSR, native pause/reduced-motion CSS, hidden noninteractive duplicates, links/alt/containment, homepage/sidebar placement, and no testimonial crossover. All external access mocked; browser animation/layout not exercised.')
})().catch(error => { console.error(error); process.exitCode = 1 })
