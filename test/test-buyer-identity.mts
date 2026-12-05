import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  abbreviateCompanyName,
  BUYER_COLORS,
  buildBuyerIdentityLookup,
  generateUniqueAbbreviation,
  getBuyerById,
  getBuyerColor,
  getBuyerDisplayName,
  getBuyerFullName,
  lookupBuyerIdentity,
  resolveBuyerColor,
  resolveBuyerIdentity,
  resolveBuyerShortLabel,
} from '../src/lib/buyerIdentity.ts'

const snapshot = JSON.parse(
  readFileSync(new URL('../src/data/reference-snapshot.json', import.meta.url), 'utf8'),
)
const buyers = snapshot.buyers

let passed = 0
function check(label, fn) {
  fn()
  passed += 1
  console.log('  ok -', label)
}

console.log('Buyer master data:', buyers.map((b) => `${b.code}=${b.name}`).join(', '))
console.log('')

console.log('abbreviateCompanyName')
check('PT BERDIKARI MAJU BERSAMA SEJAHTERA -> BMBS', () => {
  assert.equal(abbreviateCompanyName('PT BERDIKARI MAJU BERSAMA SEJAHTERA'), 'BMBS')
})
check('strips PT/CV legal forms', () => {
  assert.equal(abbreviateCompanyName('CV JAYANATA SUKSES MANDIRI'), 'JSM')
})
check('empty -> em dash', () => {
  assert.equal(abbreviateCompanyName(''), '—')
  assert.equal(abbreviateCompanyName(null), '—')
})

console.log('resolveBuyerIdentity (name -> full identity)')
check('known buyer VAN resolves code + full name + colour', () => {
  const id = resolveBuyerIdentity('VERITAS AGRO NUSANTARA', buyers)
  assert.equal(id.code, 'VAN')
  assert.equal(id.shortLabel, 'VAN')
  assert.equal(id.fullName, 'PT VERITAS AGRO NUSANTARA')
  assert.equal(id.color, BUYER_COLORS.VAN)
})
check('case-insensitive + whitespace tolerant', () => {
  const id = resolveBuyerIdentity('  berdikari maju bersama sejahtera ', buyers)
  assert.equal(id.code, 'BMBS')
  assert.equal(id.color, BUYER_COLORS.BMBS)
})
check('every master buyer round-trips through identity', () => {
  for (const buyer of buyers) {
    const id = resolveBuyerIdentity(buyer.name, buyers)
    assert.equal(id.code, buyer.code.toUpperCase(), `code for ${buyer.name}`)
    assert.equal(id.color, BUYER_COLORS[buyer.code.toUpperCase()], `colour for ${buyer.code}`)
    assert.equal(id.fullName, buyer.companyName, `fullName for ${buyer.code}`)
  }
})

console.log('colour stability (single source of truth)')
check('same buyer -> identical colour everywhere', () => {
  const a = resolveBuyerColor('OGI')
  const b = resolveBuyerIdentity('OCTAYNE GREEN INDONESIA', buyers).color
  assert.equal(a, b)
})
check('unlisted buyer gets deterministic fallback colour', () => {
  const first = resolveBuyerColor('', 'UNKNOWN TRADING CO')
  const second = resolveBuyerColor('', 'UNKNOWN TRADING CO')
  assert.equal(first, second)
  assert.match(first, /^#[0-9a-f]{6}$/i)
})
check('distinct listed buyers have distinct colours', () => {
  const colours = buyers.map((b) => resolveBuyerColor(b.code))
  assert.equal(new Set(colours).size, colours.length, 'all buyer colours unique')
})
check('different buyers usually differ (no accidental collision for our set)', () => {
  const colours = buyers.map((b) => resolveBuyerColor(b.code))
  const unique = new Set(colours)
  assert.ok(unique.size >= buyers.length - 1)
})

console.log('lookup index')
check('buildBuyerIdentityLookup + lookupBuyerIdentity hit', () => {
  const lookup = buildBuyerIdentityLookup(buyers)
  const id = lookupBuyerIdentity('YOBEL TRADE INDONESIA', lookup, buyers)
  assert.equal(id.code, 'YOBEL')
  assert.equal(id.shortLabel, 'YOBEL')
  assert.equal(id.color, BUYER_COLORS.YOBEL)
})
check('lookup falls back for unknown name without throwing', () => {
  const lookup = buildBuyerIdentityLookup(buyers)
  const id = lookupBuyerIdentity('GHOST BUYER XYZ', lookup, buyers)
  assert.equal(id.shortLabel, abbreviateCompanyName('GHOST BUYER XYZ'))
  assert.match(id.color, /^#[0-9a-f]{6}$/i)
})
check('short/full helpers agree with identity resolver', () => {
  assert.equal(resolveBuyerShortLabel('AGROS PANGAN INDONESIA', buyers), 'AGROS')
  assert.equal(getBuyerFullName(buyers.find((b) => b.code === 'AGROS')), 'PT AGROS PANGAN INDONESIA')
})

console.log('official colour spec (section 3)')
check('BMBS=emerald, VAN=blue, OGI=orange, AGROS=lime, YOBEL=purple', () => {
  assert.equal(BUYER_COLORS.BMBS, '#178461')
  assert.equal(BUYER_COLORS.VAN, '#3983d5')
  assert.equal(BUYER_COLORS.OGI, '#f5a34a')
  assert.equal(BUYER_COLORS.AGROS, '#83b93f')
  assert.equal(BUYER_COLORS.YOBEL, '#8b63c7')
})
check('identity colour matches official spec for each named buyer', () => {
  assert.equal(resolveBuyerIdentity('BERDIKARI MAJU BERSAMA SEJAHTERA', buyers).color, BUYER_COLORS.BMBS)
  assert.equal(resolveBuyerIdentity('VERITAS AGRO NUSANTARA', buyers).color, BUYER_COLORS.VAN)
  assert.equal(resolveBuyerIdentity('OCTAYNE GREEN INDONESIA', buyers).color, BUYER_COLORS.OGI)
  assert.equal(resolveBuyerIdentity('AGROS PANGAN INDONESIA', buyers).color, BUYER_COLORS.AGROS)
  assert.equal(resolveBuyerIdentity('YOBEL TRADE INDONESIA', buyers).color, BUYER_COLORS.YOBEL)
})

console.log('unique abbreviation generation (section 2)')
check('Borneo Energy Resources -> BER', () => {
  assert.equal(abbreviateCompanyName('Borneo Energy Resources'), 'BER')
})
check('Global Palm Products -> GPP', () => {
  assert.equal(abbreviateCompanyName('Global Palm Products'), 'GPP')
})
check('New Company Trading Indonesia -> NCTI (Company kept)', () => {
  assert.equal(abbreviateCompanyName('New Company Trading Indonesia'), 'NCTI')
})
check('legal suffix SDN BHD ignored', () => {
  assert.equal(abbreviateCompanyName('Acme Foods SDN BHD'), 'AF')
})
check('conflict: second BER becomes BER2, then BER3', () => {
  assert.equal(generateUniqueAbbreviation('Borneo Energy Resources', ['BER']), 'BER2')
  assert.equal(generateUniqueAbbreviation('Borneo Energy Resources', ['BER', 'BER2']), 'BER3')
})
check('conflict-free abbreviation returned unchanged', () => {
  assert.equal(generateUniqueAbbreviation('Borneo Energy Resources', ['VAN', 'OGI']), 'BER')
})

console.log('named display utilities (section 3)')
check('getBuyerDisplayName returns master code', () => {
  const buyer = buyers.find((b) => b.code === 'BMBS')
  assert.equal(getBuyerDisplayName(buyer), 'BMBS')
})
check('getBuyerFullName returns company name, never abbreviation', () => {
  const buyer = buyers.find((b) => b.code === 'VAN')
  assert.equal(getBuyerFullName(buyer), 'PT VERITAS AGRO NUSANTARA')
})
check('getBuyerColor matches central registry', () => {
  const buyer = buyers.find((b) => b.code === 'YOBEL')
  assert.equal(getBuyerColor(buyer), BUYER_COLORS.YOBEL)
})
check('getBuyerById finds by permanent id; unknown -> undefined', () => {
  const buyer = buyers[0]
  assert.equal(getBuyerById(buyer.id, buyers)?.id, buyer.id)
  assert.equal(getBuyerById('does-not-exist', buyers), undefined)
})

console.log('data-protection invariants')
check('resolver never mutates buyer objects or names', () => {
  const before = JSON.stringify(buyers)
  resolveBuyerIdentity('VERITAS AGRO NUSANTARA', buyers)
  buildBuyerIdentityLookup(buyers)
  assert.equal(JSON.stringify(buyers), before, 'buyer master data unchanged')
})

console.log(`\nAll ${passed} checks passed.`)