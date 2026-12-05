import type { Dataset, Delivery } from '../types'

/**
 * DEV-ONLY sample data seeder. Generates realistic deliveries for the current
 * month so the dashboard/charts can be previewed. This is NOT part of the
 * production app — it only runs when explicitly invoked from the dev console
 * (window.__seedDemo()) and writes to the app's localStorage dataset.
 */
export function buildDemoDeliveries(dataset: Dataset, month: string): Delivery[] {
  const factories = dataset.factories.filter((f) => f.status === 'active')
  const buyers = dataset.buyers.filter((b) => b.status === 'active')
  const origins = dataset.originRegions ?? []
  const destinations = dataset.destinations ?? []
  const plates = ['KT 8021 AB', 'KT 7745 CD', 'DA 1182 EF', 'KT 9903 GH', 'DA 4410 IJ', 'KT 6621 KL']
  const [year, mon] = month.split('-').map(Number)
  const daysInMonth = new Date(year, mon, 0).getDate()

  const out: Delivery[] = []
  let seq = 1
  for (let day = 1; day <= daysInMonth; day += 1) {
    // Skip a few Sundays for realism
    const date = new Date(year, mon - 1, day)
    if (date.getDay() === 0 && day % 2 === 0) continue
    const tripsToday = 1 + ((day * 7) % 3)
    for (let t = 0; t < tripsToday; t += 1) {
      const f = factories[(day + t) % factories.length]
      const b = buyers[(day * 2 + t) % buyers.length]
      const o = origins[(day + t) % Math.max(1, origins.length)]
      const dest = destinations[(day + t) % Math.max(1, destinations.length)]
      const iso = `${month}-${String(day).padStart(2, '0')}`
      const qtyMt = Number((18 + ((day * 13 + t * 7) % 22) + Math.random() * 3).toFixed(2))
      const qtyKg = Math.round(qtyMt * 1000)
      out.push({
        id: `demo-${month}-${seq}`,
        referenceNo: `BBM-PKS-${String(seq).padStart(4, '0')}-${(f?.code ?? 'FAC')}-${plates[(day + t) % plates.length].replace(/\s/g, '')}-${String(day).padStart(2, '0')}${String(mon).padStart(2, '0')}${String(year).slice(-2)}`,
        deliveryCode: null,
        sequenceNumber: seq,
        commodityCode: 'PKS',
        date: iso,
        year,
        month,
        week: 1,
        weekOfMonth: Math.ceil(day / 7),
        factoryId: f?.id ?? 'fac',
        factory: f?.name ?? 'Factory',
        buyerId: b?.id ?? 'buy',
        buyer: b?.name ?? 'Buyer',
        supplierId: 'sup',
        supplier: 'Internal',
        originId: o?.id ?? 'org',
        originCode: o?.code ?? 'ORG',
        origin: o?.name ?? 'Origin',
        destination: dest?.name ?? 'Destination',
        truckPlate: plates[(day + t) % plates.length],
        vehicleCode: null,
        quantityMt: qtyMt,
        quantityKg: qtyKg,
        orderedQtyMt: null,
        dispatchedQtyMt: null,
        receivedQtyMt: null,
        acceptedQtyMt: null,
        status: 'delivered',
        purchasePriceIdrPerMt: 1250000,
        salesPriceIdrPerMt: 1450000,
        truckingCostIdr: 4500000,
        operationalCostIdr: 750000,
        notes: 'Sample data',
        source: 'manual',
        createdAt: `${iso}T08:00:00.000Z`,
        updatedAt: null,
      })
      seq += 1
    }
  }
  return out
}