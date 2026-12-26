// Offline: the registered company's approved details, and that every page takes them from one place.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

const root = path.resolve(__dirname, '..')
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')
const mod = { exports: {} }
new Function('exports', 'module', ts.transpileModule(read('src/lib/site/company.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(mod.exports, mod)
const { COMPANY, COMPANY_COPY: copy, COMPANY_SOCIAL } = mod.exports

assert.deepEqual(COMPANY, {
  legalName: 'Hbee Digital Systems Limited', brandName: 'Hbee Digitals', registrationNumber: 'RC 10081873',
  type: 'Private company limited by shares, Nigeria', incorporated: 'December 21, 2026', email: 'contact@hbeedigitals.com',
  whatsapp: { display: '+234 815 315 3827', href: 'https://wa.me/2348153153827' },
})
assert.equal(copy.footer(2031), '© 2031 Hbee Digital Systems Limited. All rights reserved. Hbee Digitals is a brand of Hbee Digital Systems Limited, a company registered in Nigeria (RC 10081873).')
assert.equal(copy.about, 'Hbee Digitals is based in Abuja, Nigeria, and works with Shopify and ecommerce brands. We’re a registered company, Hbee Digital Systems Limited (RC 10081873). Your agreement and invoice come from the company, and you’ll know who is working on your store.')
assert.equal(copy.panel.heading, 'A company you can look up')
assert.equal(copy.panel.text, 'Hbee Digital Systems Limited was registered with Nigeria’s Corporate Affairs Commission on December 21, 2026. RC 10081873.')
assert.equal(copy.terms, 'These terms are between you and Hbee Digital Systems Limited (RC 10081873), the company behind the Hbee Digitals brand (“Hbee”, “we”, “us”).')
assert.equal(`${copy.privacy} ${COMPANY.email}.`, 'Hbee Digital Systems Limited (RC 10081873), the company behind the Hbee Digitals brand, is responsible for the personal information you share with us. For privacy questions, write to contact@hbeedigitals.com.')

// Each page uses the shared wording.
for (const [file, use] of [
  ['src/app/(site)/terms/page.tsx', 'notice={COMPANY_COPY.terms}'], ['src/app/(site)/privacy/page.tsx', '{COMPANY_COPY.privacy}'],
  ['src/app/(site)/about/page.tsx', '<AboutCompany />'], ['src/components/site/contact/ContactSections.tsx', '{COMPANY_COPY.replyTime}'],
  ['src/components/site/layout/SiteFooter.tsx', 'COMPANY_COPY.footer(new Date().getFullYear())'],
]) assert.ok(read(file).includes(use), `${file}: ${use}`)

// One source, the right LinkedIn address, and no wording that implies a quality approval.
const walk = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : [`${dir}/${d.name}`]))
const sources = walk('src').filter((f) => /\.tsx?$/.test(f))
assert.deepEqual(sources.filter((f) => read(f).includes('10081873')), ['src/lib/site/company.ts'], 'the registration number is written once')
assert.deepEqual(sources.filter((f) => /linkedin\.com\/company\/hbeedigitals/.test(read(f))), [], 'the old LinkedIn address is gone')
assert.ok(COMPANY_SOCIAL.some((s) => s.href === 'https://linkedin.com/company/hbee-digitals'))
assert.deepEqual(sources.filter((f) => f !== 'src/lib/site/company.ts' && /CAC Certified/i.test(read(f))), [])
assert.ok(!JSON.stringify([COMPANY, copy]).match(/CAC Certified|registered office/i))

// Only the optimized WebP is published, with the dimensions the page reserves; the large original never sits in public/.
assert.deepEqual(fs.readdirSync(path.join(root, 'public/images/company')), ['hbee-cac-certificate.webp'])
const webp = fs.readFileSync(path.join(root, 'public/images/company/hbee-cac-certificate.webp'))
assert.equal(webp.toString('latin1', 8, 16), 'WEBPVP8X')
assert.ok(webp.length < 500_000, 'the certificate stays under 500 KB')
assert.ok(read('src/components/site/about/CompanyCertificate.tsx').includes(`hbee-cac-certificate.webp', width: ${webp.readUIntLE(24, 3) + 1}, height: ${webp.readUIntLE(27, 3) + 1}`))

console.log('PASS: registered company details, page wording, social addresses and certificate')
