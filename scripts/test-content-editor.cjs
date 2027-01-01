// Offline tests for the article editor helpers, the live-page check, the worker switch and the scheduler file.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
const root = path.resolve(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n')
let checks = 0
const eq = (a, b, m) => { checks += 1; assert.deepEqual(a, b, m) }, ok = (v, m) => { checks += 1; assert.ok(v, m) }
function load(file, mocks = {}) { const mod = { exports: {} }; new Function('require', 'module', 'exports', ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)((n) => mocks[n] ?? require(n), mod, mod.exports); return mod.exports }
const P = load('src/lib/admin/content-package.ts')

/* text and addresses */
for (const [a, b] of [['Hello, World!', 'hello-world'], ["What's Next & Why", 'whats-next-and-why'], ['  Café — Déjà vu  ', 'cafe-deja-vu'], ['!!!', ''], ['a'.repeat(200), 'a'.repeat(120)]]) eq(P.slugify(a), b, 'slug of ' + a.slice(0, 20))
for (const [a, b] of [['https://x.com/a?b=1&c=2', 'https://x.com/a?b=1&amp;c=2'], ['https://x.com/?a=1&amp;b=2', 'https://x.com/?a=1&amp;b=2'], ['/services', '/services'], ['#part', '#part'], ['mailto:a@b.co', 'mailto:a@b.co'], ['javascript:alert(1)', null], ['//evil.test', null], ['/\\evil.test', null], ['data:text/html,x', null], ['https://x.com/" onclick="x', null], ['', null]]) eq(P.safeLink(a), b, 'link ' + a)
eq(P.paragraphsFromText('One\nstill one\n\n- a\n- <b>\n\nTwo'), '<p>One<br>still one</p>\n\n<ul>\n  <li>a</li>\n  <li>&lt;b&gt;</li>\n</ul>\n\n<p>Two</p>', 'plain text becomes paragraphs and lists, escaped')
eq([P.estimatedMinutes(''), P.estimatedMinutes('<p>' + 'word '.repeat(1000) + '</p>')], [1, 5], 'reading time')

/* pasted content: rebuilt from a short list of tags */
const T = (t) => ({ nodeType: 3, nodeName: '#text', textContent: t, childNodes: [] })
const E = (name, kids = [], attrs = {}) => ({ nodeType: 1, nodeName: name.toUpperCase(), childNodes: kids.map((k) => (typeof k === 'string' ? T(k) : k)), get textContent() { return this.childNodes.map((c) => c.textContent).join('') }, getAttribute: (n) => attrs[n] ?? null })
const clean = (...kids) => P.cleanPasted(E('body', kids))
eq(clean(E('b', [E('h1', ['Title']), E('p', [E('span', ['Bold'], { style: 'font-weight:700' }), ' and ', E('a', ['link'], { href: 'https://x.co/?a=1&b=2' })])], { style: 'font-weight:normal' })), '<h2>Title</h2>\n\n<p><strong>Bold</strong> and <a href="https://x.co/?a=1&amp;b=2">link</a></p>', 'a Google Docs paste')
eq(clean(E('script', ['alert(1)']), E('style', ['x']), E('p', ['Hi', E('img', [], { src: 'x', onerror: 'y' })], { onclick: 'x' }), E('a', ['bad'], { href: 'javascript:x' })), '<p>Hi</p>\n\n<p>bad</p>', 'scripts, styles, handlers, pictures and unsafe links do not come through')
eq(clean(E('p', ['1 < 2 & <script>'])), '<p>1 &lt; 2 &amp; &lt;script&gt;</p>', 'typed angle brackets stay text')
eq(clean(E('table', [E('tbody', [E('tr', [E('th', ['A']), E('th', ['B'])]), E('tr', [E('td', ['1']), E('td', ['2'])])])])), '<table>\n  <tr><th>A</th><th>B</th></tr>\n  <tr><td>1</td><td>2</td></tr>\n</table>', 'tables are kept')
eq(clean(E('ul', [E('li', [E('p', ['one'])]), E('li', ['two'])]), 'loose text'), '<ul>\n  <li>one</li>\n  <li>two</li>\n</ul>\n\n<p>loose text</p>', 'lists, and text outside a paragraph')

/* images */
const img = { key: 'inline-1', role: 'inline', sha256: 'a'.repeat(64), bytes: 9, mime: 'image/png', width: 10, height: 20, alt: 'A "quoted" <b> chart' }
const fig = P.imageFigure(img, 'Cap & tion'); ok(fig.includes('src="{{media:inline-1}}"') && fig.includes('alt="A &quot;quoted&quot; &lt;b&gt; chart"') && fig.includes('<figcaption>Cap &amp; tion</figcaption>'), 'figure markup is escaped'); ok(P.imageFigure({ ...img, decorative: true }, '').includes('alt=""'), 'a decorative image has empty alt text')
eq(P.removeImage(`<p>a</p>\n${fig}\n<p>b</p><figure><img src="{{media:inline-10}}" alt="x"></figure>`, 'inline-1'), '<p>a</p>\n<p>b</p><figure><img src="{{media:inline-10}}" alt="x"></figure>', 'removing one image leaves its neighbours')

/* package round trip: nothing the editor does not show is lost */
const old = { schema: 'hbee.content.package/1', article: { title: 'Old', slug: 'old', excerpt: 'e'.repeat(30), author: 'Me', content_html: '<p>x</p>', read_time_minutes: 3, tags: ['a', 'b'] }, seo: { seo_title: 'S', seo_description: 'D', focus_keyword: 'k', canonical_url: 'https://hbeedigitals.com/insights/old', og_title: 'OG' }, media: [], validity: { valid_from: '2030-01-01' }, editorial: { ai_assisted: true, notes: 'n' }, research: { r: 1 }, social: { s: 1 } }
eq(P.buildPackage(P.formFromPackage(old), [], old), old, 'opening and saving changes nothing')
const changed = P.buildPackage({ ...P.formFromPackage(old), ogTitle: '', validFrom: '', readTime: '' }, [img], old); eq(['og_title' in changed.seo, 'validity' in changed, changed.article.read_time_minutes, changed.research], [false, false, 1, { r: 1 }], 'cleared fields disappear, hidden ones stay')
eq(P.buildPackage({ ...P.EMPTY_FORM, title: 'Cafe\u0301' }, [], {}).article.title, 'Café', 'text is normalised')
const good = { ...P.EMPTY_FORM, title: 'T', slug: 'a-b', excerpt: 'e'.repeat(30), focusKeyword: 'k', html: '<p>' + 'word '.repeat(60) + '</p>' }
eq(P.problemsWith(good, []), [], 'a complete article has no problems')
for (const [change, media, re] of [[{ title: '' }, [], /title/], [{ slug: 'A b' }, [], /web address/], [{ excerpt: 'x' }, [], /summary/], [{ html: 'x' }, [], /Write the article/], [{ focusKeyword: '' }, [], /focus/], [{ title: 'a<b' }, [], /Remove </], [{ html: good.html + '<h1>x</h1>' }, [], /H2/], [{}, [{ ...img, alt: '' }], /Describe/], [{}, [img], /Insert the image/], [{ html: good.html + '{{media:gone}}' }, [], /was removed/]]) ok(P.problemsWith({ ...good, ...change }, media).some((p) => re.test(p)), 'reports: ' + re)

/* live page check */
const L = load('src/lib/content-publishing/live-check.ts'), url = 'https://hbeedigitals.com/insights/a'
const page = (o = {}) => `<head>${o.head ?? ''}<script type="application/ld+json">${JSON.stringify({ '@type': 'BlogPosting', headline: o.headline ?? 'SEO' })}</script></head><h1>${o.h1 ?? 'Tom &amp; Co'}</h1>`
const visit = (html, init, img200 = true) => async (u) => (u === url ? new Response(html, init) : new Response(null, { status: img200 ? 200 : 404, headers: { 'content-type': 'image/png' } }))
const check = (f) => L.checkLivePage(f, { url, title: 'Tom & Co', seoTitle: 'SEO', images: ['https://cdn.test/i.png'] })
;(async () => {
  eq((await check(visit(page()))).ok, true, 'the right page passes')
  for (const [name, f] of [['404', visit('x', { status: 404 })], ['redirect', visit('', { status: 302, headers: { location: '/' } })], ['another article', visit(page({ h1: 'Other', headline: 'Other' }))], ['noindex', visit(page({ head: '<meta name="robots" content="noindex">' }))], ['missing image', visit(page(), {}, false)], ['network failure', async () => { throw new Error('x') }]]) eq((await check(f)).ok, false, name + ' is not a pass')

  /* the switch */
  const R = load('src/lib/content-publishing/runtime.ts', new Proxy({}, { get: () => ({}), has: () => true }))
  for (const [env, on] of [[{}, false], [{ CONTENT_WORKER_ENABLED: 'true' }, true], [{ CONTENT_WORKER_ENABLED: 'yes' }, false], [{ CONTENT_WORKER_ENABLED: 'true', VERCEL: '1', VERCEL_ENV: 'preview' }, false], [{ CONTENT_WORKER_ENABLED: 'true', VERCEL_ENV: 'preview' }, false], [{ CONTENT_WORKER_ENABLED: 'true', VERCEL: '1', VERCEL_ENV: 'production' }, true]]) eq(R.workerEnabled(env), on, 'worker switch ' + JSON.stringify(env))

  /* scheduler file */
  const y = read('.github/workflows/content-worker.yml')
  ok(/if: vars\.CONTENT_WORKER_ENABLED == 'true' && github\.ref == 'refs\/heads\/main'/.test(y), 'the schedule is off until the owner enables it, and only runs from main'); ok(/permissions: \{\}/.test(y) && !/uses:/.test(y), 'no repository access and no third-party actions')
  ok(/--output \/dev\/null/.test(y) && !/echo.*\$\{?CRON_SECRET/.test(y) && !/--location| -L /.test(y), 'the public log cannot show the answer or the secret, and redirects are not followed'); ok(/cron: '3,18,33,48 5-8 \* \* \*'/.test(y), 'runs shortly after 06:00 Lagos'); ok(!/content-publishing/.test(read('vercel.json')), 'no Vercel cron was added')
  console.log(`content editor and publishing helpers: ${checks} checks passed`)
})().catch((e) => { console.error(e); process.exit(1) })
