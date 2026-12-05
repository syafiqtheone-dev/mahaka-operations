import type { Buyer } from '../types'

/**
 * ============================================================================
 * GLOBAL BUYER IDENTITY SYSTEM — SINGLE SOURCE OF TRUTH
 * ============================================================================
 * Every dashboard page, chart, table, and tooltip that needs to present a
 * buyer (short label, full legal name, or chart colour) MUST obtain it from
 * this module. Do not redefine abbreviations or colour arrays elsewhere.
 *
 * Presentation only: this module never mutates buyer master data, ids, foreign
 * keys, or historical delivery records.
 */

/**
 * Corporate legal-form tokens that carry no meaning for a short abbreviation.
 * They are skipped so "PT BERDIKARI ..." and "BERDIKARI ..." collapse to the
 * same code, and "PT ... SDN BHD" style suffixes are ignored.
 */
const CORPORATE_STOP_WORDS = new Set([
  'PT',
  'CV',
  'UD',
  'PD',
  'TBK',
  'LTD',
  'LIMITED',
  'INC',
  'LLC',
  'CORP',
  'CORPORATION',
  'SDN',
  'BHD',
  'BERHAD',
  'PLC',
  'PTE',
  'SA',
  'AG',
  'BV',
  'NV',
  'GMBH',
  'SPA',
  'PTY',
])

/**
 * Centralised, stable colour registry for buyers.
 *
 * Keyed by the buyer's official master-data code (upper-cased). Assigning a
 * colour here guarantees the SAME colour everywhere a buyer appears — donut
 * slice, legend dot, bar, rank list, table swatch — regardless of sort order or
 * filtering. Add or recolour a buyer by editing this one map; nothing else needs
 * to change.
 *
 * Official BBM palette (per specification):
 *   BMBS → Emerald Green, VAN → Blue, OGI → Orange,
 *   AGROS → Lime Green, YOBEL → Purple.
 */
export const BUYER_COLORS: Record<string, string> = {
  BMBS: '#178461', // Emerald green
  VAN: '#3983d5', //  Blue
  OGI: '#f5a34a', //  Orange
  AGROS: '#83b93f', // Lime green
  YOBEL: '#8b63c7', // Purple
  JSM: '#268d78', //  Teal (additional buyer — distinct from the five above)
}

/**
 * Fallback palette used for any buyer without an explicit entry in
 * BUYER_COLORS. Colours are assigned deterministically (by stable key hash) so
 * an unlisted buyer keeps the same colour across renders and sessions.
 */
const FALLBACK_BUYER_COLORS = [
  '#268d78',
  '#b58b2a',
  '#4f46e5',
  '#0891b2',
  '#c2703a',
  '#2c74c4',
  '#9c3d6e',
  '#5a8f2f',
]

const FALLBACK_COLOR = '#6d8090'

export interface BuyerIdentity {
  /** Original master-data name — never altered. */
  name: string
  /** Stable master-data code (e.g. "BMBS"); generated abbreviation when absent. */
  code: string
  /** Short presentation label shown in charts, legends, and rankings. */
  shortLabel: string
  /** Full company / legal name for titles, aria labels, and tooltips. */
  fullName: string
  /** Stable presentation colour (hex). */
  color: string
}

/**
 * Builds a short, readable abbreviation from a company name by taking the first
 * letter of each meaningful word. Punctuation, extra whitespace, and corporate
 * legal forms (PT, CV, TBK, …) are ignored. The result is upper-cased. Empty or
 * letterless names return an em-dash placeholder.
 *
 * Presentation-only helper; never mutates the source name.
 */
export function abbreviateCompanyName(name: string | null | undefined): string {
  if (!name) return '—'
  const words = name
    .split(/[^A-Za-z0-9]+/)
    .map((word) => word.trim())
    .filter((word) => word.length > 0 && /[A-Za-z]/.test(word))
    .filter((word) => !CORPORATE_STOP_WORDS.has(word.toUpperCase()))
  if (!words.length) return '—'
  return words.map((word) => word[0]!.toUpperCase()).join('')
}

/**
 * Generates an abbreviation that does not collide with any code already in use.
 *
 * Starts from {@link abbreviateCompanyName}; if that base abbreviation is taken,
 * appends an incrementing numeric suffix (BASE, BASE2, BASE3, …) until unique.
 * Comparison is case-insensitive and ignores the em-dash placeholder.
 */
export function generateUniqueAbbreviation(
  name: string | null | undefined,
  existingCodes: Iterable<string>,
): string {
  const taken = new Set(
    [...existingCodes]
      .map((code) => (code ?? '').trim().toUpperCase())
      .filter((code) => code && code !== '—'),
  )
  const base = abbreviateCompanyName(name)
  if (base === '—') return base
  const candidate = base.toUpperCase()
  if (!taken.has(candidate)) return candidate
  let suffix = 2
  while (taken.has(`${candidate}${suffix}`)) suffix += 1
  return `${candidate}${suffix}`
}

/** Stable, order-independent hash used to pick a fallback colour. */
function stableHash(value: string): number {
  let hash = 0
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) | 0
  }
  return Math.abs(hash)
}

/** Resolves the presentation colour for a buyer code / name. */
export function resolveBuyerColor(
  code: string | null | undefined,
  name?: string | null,
): string {
  const key = (code ?? '').trim().toUpperCase()
  if (key && BUYER_COLORS[key]) return BUYER_COLORS[key]
  const seed = key || (name ?? '').trim().toUpperCase()
  if (!seed) return FALLBACK_COLOR
  return FALLBACK_BUYER_COLORS[stableHash(seed) % FALLBACK_BUYER_COLORS.length]
}

/**
 * Centralised resolver: turns a raw buyer name (as stored on a delivery) plus
 * the buyer master list into a full presentation identity.
 *
 * Buyers are matched case-insensitively against master data by name. When the
 * name is unknown (e.g. a legacy record without master data) the resolver still
 * returns a sensible identity derived from the name itself, so the UI never
 * breaks.
 */
export function resolveBuyerIdentity(
  name: string | null | undefined,
  buyers: Buyer[],
): BuyerIdentity {
  const rawName = (name ?? '').trim()
  if (!rawName) {
    return {
      name: '',
      code: '—',
      shortLabel: '—',
      fullName: '—',
      color: FALLBACK_COLOR,
    }
  }
  const target = rawName.toLowerCase()
  const match = buyers.find((buyer) => buyer.name.trim().toLowerCase() === target)
  const code = (match?.code ?? '').trim().toUpperCase() || abbreviateCompanyName(rawName)
  const fullName = (match?.companyName ?? match?.name ?? rawName).trim() || rawName
  return {
    name: match?.name ?? rawName,
    code,
    shortLabel: code || rawName,
    fullName,
    color: resolveBuyerColor(match?.code, rawName),
  }
}

/**
 * Builds a lookup from lowercased buyer name to its official master-data code.
 * Buyers without a stored code are omitted so callers fall back to the generated
 * abbreviation.
 */
export function buildBuyerCodeLookup(buyers: Buyer[]): Map<string, string> {
  const lookup = new Map<string, string>()
  for (const buyer of buyers) {
    const key = buyer.name.trim().toLowerCase()
    const code = (buyer.code ?? '').trim()
    if (key && code) lookup.set(key, code.toUpperCase())
  }
  return lookup
}

/**
 * Resolves the short display label for a buyer: the official master-data code
 * when one exists (so charts match delivery reference codes and reports),
 * otherwise a dynamically generated abbreviation of the company name.
 *
 * @deprecated Prefer {@link resolveBuyerIdentity} / {@link resolveBuyerShortLabel}
 * for new code so colour and full name come from the same source of truth.
 */
export function resolveBuyerLabel(
  name: string | null | undefined,
  lookup?: Map<string, string>,
): string {
  if (!name) return '—'
  const code = lookup?.get(name.trim().toLowerCase())
  if (code && code.trim()) return code.trim().toUpperCase()
  return abbreviateCompanyName(name)
}

/**
 * Resolves the short display label using the buyer master list directly.
 * Convenience wrapper around {@link resolveBuyerIdentity}.
 */
export function resolveBuyerShortLabel(name: string | null | undefined, buyers: Buyer[]): string {
  return resolveBuyerIdentity(name, buyers).shortLabel
}

/**
 * Resolves the full company / legal name using the buyer master list directly.
 * Convenience wrapper around {@link resolveBuyerIdentity}.
 */
export function resolveBuyerFullName(name: string | null | undefined, buyers: Buyer[]): string {
  return resolveBuyerIdentity(name, buyers).fullName
}

export type BuyerIdentityLookup = Map<string, BuyerIdentity>

/**
 * Builds a name → {@link BuyerIdentity} map from the buyer master list. Pages
 * should memoise this once and reuse it for every buyer they render, which keeps
 * labels and colours consistent throughout a page and across pages.
 */
export function buildBuyerIdentityLookup(buyers: Buyer[]): BuyerIdentityLookup {
  const lookup: BuyerIdentityLookup = new Map()
  for (const buyer of buyers) {
    const identity = resolveBuyerIdentity(buyer.name, buyers)
    lookup.set(buyer.name.trim().toLowerCase(), identity)
    lookup.set(buyer.name, identity)
  }
  return lookup
}

/**
 * Resolves a buyer identity from a prebuilt lookup, falling back to computing
 * one from the raw name when the buyer is not in the master list.
 */
export function lookupBuyerIdentity(
  name: string | null | undefined,
  lookup: BuyerIdentityLookup,
  buyers: Buyer[],
): BuyerIdentity {
  if (!name) return resolveBuyerIdentity(name, buyers)
  return lookup.get(name) ?? lookup.get(name.trim().toLowerCase()) ?? resolveBuyerIdentity(name, buyers)
}

/* ============================================================================
 * NAMED DISPLAY UTILITIES (object-based public API)
 * ----------------------------------------------------------------------------
 * These wrap the resolvers above for callers that already hold a Buyer object
 * (e.g. master-data screens, the add-delivery form). Dashboard components that
 * only have a buyer *name* on a delivery should keep using the identity lookup
 * helpers above.
 * ========================================================================== */

/**
 * Returns the official short display name for a buyer: its master-data code
 * when present, otherwise an auto-generated abbreviation of the company name.
 * Predefined (master-data) abbreviations always take priority.
 */
export function getBuyerDisplayName(buyer: Buyer | null | undefined): string {
  if (!buyer) return '—'
  const code = (buyer.code ?? '').trim().toUpperCase()
  if (code) return code
  return abbreviateCompanyName(buyer.name ?? buyer.companyName)
}

/**
 * Returns the full legal / company name for a buyer (never an abbreviation).
 * Falls back to the master-data name when no company name is stored.
 */
export function getBuyerFullName(buyer: Buyer | null | undefined): string {
  if (!buyer) return '—'
  return (buyer.companyName ?? '').trim() || (buyer.name ?? '').trim() || '—'
}

/**
 * Returns the stable presentation colour for a buyer, sourced from the central
 * {@link BUYER_COLORS} registry (with a deterministic fallback for new buyers).
 */
export function getBuyerColor(buyer: Buyer | null | undefined): string {
  if (!buyer) return FALLBACK_COLOR
  return resolveBuyerColor(buyer.code, buyer.name)
}

/**
 * Finds a buyer by its permanent master-data id. Returns `undefined` when the
 * id is unknown. Never mutates the list.
 */
export function getBuyerById(
  buyerId: string | null | undefined,
  buyers: Buyer[],
): Buyer | undefined {
  if (!buyerId) return undefined
  return buyers.find((buyer) => buyer.id === buyerId)
}