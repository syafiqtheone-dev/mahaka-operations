/**
 * Backwards-compatible re-export shim.
 *
 * The buyer identity system now lives in `buyerIdentity.ts`, which is the single
 * source of truth for buyer short labels, full names, and stable colours. This
 * file only re-exports that module so existing imports keep working while all
 * logic stays centralised in one place.
 */
export {
  abbreviateCompanyName,
  generateUniqueAbbreviation,
  buildBuyerCodeLookup,
  resolveBuyerLabel,
  BUYER_COLORS,
  resolveBuyerColor,
  resolveBuyerIdentity,
  resolveBuyerShortLabel,
  resolveBuyerFullName,
  buildBuyerIdentityLookup,
  lookupBuyerIdentity,
  getBuyerDisplayName,
  getBuyerFullName,
  getBuyerColor,
  getBuyerById,
} from './buyerIdentity'

export type { BuyerIdentity, BuyerIdentityLookup } from './buyerIdentity'