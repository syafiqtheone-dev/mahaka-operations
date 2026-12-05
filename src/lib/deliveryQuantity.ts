import type { Delivery } from '../types'

/**
 * The single quantity basis used across the app: accepted → received →
 * dispatched → ordered → delivered, with cancelled deliveries contributing zero.
 * Extracted into a dependency-free module so it can be shared by the data engine
 * and the deposit ledger engine (which must stay pure / node-testable).
 */
export function getDeliveryQuantity(delivery: Delivery) {
  if (delivery.status === 'cancelled') return 0
  return (
    delivery.acceptedQtyMt ??
    delivery.receivedQtyMt ??
    delivery.dispatchedQtyMt ??
    delivery.orderedQtyMt ??
    delivery.quantityMt
  )
}

export function getQuantityBasis(delivery: Delivery) {
  if (delivery.acceptedQtyMt != null) return 'accepted'
  if (delivery.receivedQtyMt != null) return 'received'
  if (delivery.dispatchedQtyMt != null) return 'dispatched'
  if (delivery.orderedQtyMt != null) return 'ordered'
  return 'delivered'
}