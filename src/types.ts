export type DeliveryStatus = 'delivered' | 'pending' | 'cancelled'

export type DataSource = 'reference-snapshot' | 'import' | 'manual'

export type DeliveryQuantityBasis =
  | 'accepted'
  | 'received'
  | 'dispatched'
  | 'ordered'

export interface Factory {
  id: string
  name: string
  code: string
  status: 'active' | 'inactive'
  province?: string
}

export interface Buyer {
  id: string
  name: string
  code: string
  companyName: string
  location: string
  status: 'active' | 'inactive'
}

export interface FactoryInput {
  name: string
  code: string
  province: string
  status: 'active' | 'inactive'
}

export interface BuyerInput {
  name: string
  code: string
  companyName: string
  location: string
  status: 'active' | 'inactive'
}

export interface MasterDataResult {
  ok: boolean
  message: string
}

export interface DepositInput {
  factoryId: string
  date: string
  quantityKg: string
  unitPriceIdrPerKg: string
  notes: string
}

export interface OriginRegion {
  id: string
  code: string
  name: string
  province: string
  /** Optional so the reference snapshot keeps loading; absent = active. */
  status?: 'active' | 'inactive'
}

export interface OriginInput {
  name: string
  code: string
  province: string
}

/* ============================================================================
 * CONTAINER MANAGEMENT
 * ========================================================================== */

export type TravelStatus = 'planned' | 'on_board' | 'arrived'
export type QuarantineStatus = 'done' | 'not_yet' | 'submitting' | 'by_agent'
export type ContainerCondition = 'stuffing' | 'full' | 'completed'

export interface Expedition {
  id: string
  name: string
  prefix: string
}

export interface ExpeditionInput {
  name: string
  prefix: string
}

export interface Container {
  id: string
  expeditionId: string
  expedition: string
  /** Prefix / owner code, upper-cased (e.g. "SPNU"). */
  prefix: string
  /** Numeric portion exactly as entered, leading zeros preserved. */
  containerNumber: string
  /** prefix + containerNumber, the unique display/search key. */
  fullContainerNumber: string
  /** Foreign key to OriginRegion (Origin Master Data). */
  originId: string
  /** Origin name snapshot at time of entry (for display stability). */
  origin: string
  destination: string
  travelStatus: TravelStatus
  quarantineStatus: QuarantineStatus
  condition: ContainerCondition
  blNumber: string
  shipName: string
  finalQuantityKg: number | null
  /** YYYY-MM. Set at registration; never changes on carry-forward. */
  operationalMonth: string
  /** ISO date-time when the container first met both completion requirements. */
  completionDate: string | null
  createdAt: string
  updatedAt: string
  createdBy: string | null
  updatedAtBy: string | null
}

export interface ContainerStatusHistory {
  id: string
  containerId: string
  field: string
  previousValue: string
  newValue: string
  changedBy: string
  changedAt: string
  note: string | null
}

export interface ContainerInput {
  expeditionId: string
  /** Used only when the "Other / custom prefix" option is selected. */
  customPrefix: string
  containerNumber: string
  originId: string
  destination: string
  travelStatus: TravelStatus
  quarantineStatus: QuarantineStatus
  condition: ContainerCondition
  blNumber: string
  shipName: string
  finalQuantityKg: string
  operationalMonth: string
}

export type ContainerQuickFilter = 'all' | 'new' | 'carried' | 'completed' | 'pending'

/* ============================================================================
 * PUD — PAID UPON DELIVERY (THIRD-PARTY PROCUREMENT)
 * ----------------------------------------------------------------------------
 * A separate commercial ledger. PUD transactions reference the physical factory
 * but are financially independent from the Factory Deposit / Overloading ledger.
 * ========================================================================== */

export type PudPaymentStatus = 'pending' | 'paid'

export interface PudTruck {
  id: string
  plate: string
  quantityKg: number
}

export interface PudTransaction {
  id: string
  referenceNo: string
  /** Delivery date (YYYY-MM-DD). */
  date: string
  /** Physical factory FK (Factory Master Data). */
  factoryId: string
  /** Physical factory name snapshot. */
  factory: string
  /** Purchasing company name (no dedicated master; free text + suggestions). */
  supplier: string
  /** Transaction-level purchase price; never inherits the direct factory price. */
  priceIdrPerKg: number
  quantityKg: number
  /** quantityKg × priceIdrPerKg, snapshotted at save time. */
  totalValueIdr: number
  /** Optional multiple-truck entries; parent quantityKg is their combined total. */
  trucks?: PudTruck[]
  paymentStatus: PudPaymentStatus
  notes: string | null
  createdAt: string
  updatedAt: string
  createdBy: string | null
  updatedAtBy: string | null
}

export interface PudPayment {
  id: string
  transactionId: string
  date: string
  amountIdr: number
  notes: string | null
  createdBy: string | null
  createdAt: string
}

export interface PudInput {
  factoryId: string
  supplier: string
  priceIdrPerKg: string
  quantityKg: string
  date: string
  paymentStatus: PudPaymentStatus
  amountPaidIdr: string
  notes: string
}

export interface Destination {
  id: string
  name: string
}

/* ============================================================================
 * EXTENDED MASTER DATA (optional collections)
 * ========================================================================== */

export interface Supplier {
  id: string
  name: string
  companyName?: string
  status: 'active' | 'inactive'
}

export interface TruckPlate {
  id: string
  plate: string
  status: 'active' | 'inactive'
}

export interface Driver {
  id: string
  name: string
  phone?: string
  status: 'active' | 'inactive'
}

export interface ProductType {
  id: string
  code: string
  name: string
  status: 'active' | 'inactive'
}

export interface LocalDestination {
  id: string
  name: string
  locationType: string
  openingBalanceMt: number
  openingBalanceDate?: string
}

export interface DeliveryTruck {
  id: string
  plate: string
  quantityKg: number
}

export interface Delivery {
  id: string
  referenceNo: string
  deliveryCode: string | null
  sequenceNumber: number | null
  commodityCode: string | null
  date: string
  year: number
  month: string
  week: number
  weekOfMonth: number
  factoryId: string
  factory: string
  buyerId: string
  buyer: string
  /** Buyer abbreviation snapshot used in the reference code (e.g. "BMBS"). */
  buyerCode?: string
  supplierId: string
  supplier: string
  originId: string
  originCode: string
  origin: string
  destination: string
  truckPlate: string
  vehicleCode: string | null
  quantityMt: number
  quantityKg: number
  orderedQtyMt: number | null
  dispatchedQtyMt: number | null
  receivedQtyMt: number | null
  acceptedQtyMt: number | null
  status: DeliveryStatus
  purchasePriceIdrPerMt: number | null
  salesPriceIdrPerMt: number | null
  truckingCostIdr: number | null
  operationalCostIdr: number | null
  notes: string | null
  source: DataSource
  createdAt: string
  updatedAt: string | null
  /**
   * Multi-truck entries for a single parent delivery. When present, the parent's
   * quantityMt/quantityKg equal the sum of these entries and the factory deposit
   * is deducted exactly once using that combined total. Legacy single-truck
   * records omit this and behave exactly as before.
   */
  trucks?: DeliveryTruck[]
}

export interface DeliveryAuditEntry {
  id: string
  deliveryId: string
  referenceCode: string
  field: string
  previousValue: string
  newValue: string
  editedBy: string
  editedAt: string
  reason: string | null
}

export interface DeliveryEditInput {
  commodityCode: string
  factoryId: string
  buyerId: string
  supplier: string
  originId: string
  destination: string
  truckPlate: string
  vehicleCode: string
  date: string
  quantityKg: string
  notes: string
}

export interface FactoryTransaction {
  id: string
  referenceNo: string
  date: string
  factoryId: string
  factory: string
  type: 'deposit' | 'delivery_deduction' | 'adjustment'
  quantityMt: number
  unitPriceIdrPerKg: number | null
  ppnRate: number
  subtotalIdr: number | null
  ppnAmountIdr: number | null
  totalAmountIdr: number | null
  deliveryId: string | null
  // Deposit-ledger extensions (Factory Deposit feature). Optional so the
  // reference snapshot and existing imports keep loading unchanged.
  grossQuantityMt?: number
  overloadingDeductionMt?: number
  netAvailableMt?: number
  notes?: string | null
  createdBy?: string | null
  createdAt?: string
  updatedAt?: string | null
}

export type OverloadingStatus = 'pending' | 'paid' | 'deduct_from_next_deposit'

export interface OverloadingRecord {
  id: string
  deliveryId: string
  referenceNo: string
  date: string
  factoryId: string
  factory: string
  quantityMt: number
  paymentStatus: 'paid' | 'unpaid'
  // Settlement-management extensions (Factory Deposit feature). Optional so the
  // reference snapshot and existing imports keep loading unchanged.
  status?: OverloadingStatus
  settledQuantityMt?: number
  remainingQuantityMt?: number
  settlementType?: 'separate_settlement' | 'deposit_deduction'
  settlementReferenceNo?: string | null
  settlementDate?: string | null
  depositReferenceNo?: string | null
  notes?: string | null
  createdBy?: string | null
  createdAt?: string
  updatedAt?: string | null
}

export interface Settings {
  monthlyTargetMt: number
  currency: 'IDR'
  companyName: string
}

export interface SnapshotMeta {
  name: string
  source: string
  sourceUrl: string
  fetchedAt: string
  recordCount: number
  firstDate: string | null
  lastDate: string | null
  quantityUnit: string
  notes: string
}

export interface Dataset {
  meta: SnapshotMeta
  factories: Factory[]
  buyers: Buyer[]
  originRegions: OriginRegion[]
  destinations: Destination[]
  localDestinations: LocalDestination[]
  deliveries: Delivery[]
  factoryTransactions: FactoryTransaction[]
  overloadingRecords: OverloadingRecord[]
  settings: Settings
  editHistory?: DeliveryAuditEntry[]
  /** Overloading settlement decisions (Factory Deposit feature). */
  overloadingSettlements?: OverloadingSettlementInput[]
  /** Audit trail for deposit edits/deletes. */
  depositHistory?: DepositAuditEntry[]
  /** Container Management master data + records. */
  expeditions?: Expedition[]
  containers?: Container[]
  containerHistory?: ContainerStatusHistory[]
  /** PUD third-party procurement ledger (independent of factory deposits). */
  pudTransactions?: PudTransaction[]
  pudPayments?: PudPayment[]
  /** Extended master data (optional; forms fall back to core collections). */
  suppliers?: Supplier[]
  truckPlates?: TruckPlate[]
  drivers?: Driver[]
  productTypes?: ProductType[]
}

export interface DashboardFilters {
  from: string
  to: string
  year: string
  month: string
  week: string
  factory: string
  buyer: string
  supplier: string
}

/* ============================================================================
 * FACTORY DEPOSIT & OVERLOADING LEDGER
 * ----------------------------------------------------------------------------
 * Pure, derived view models produced by src/lib/depositLedger.ts. They are never
 * persisted verbatim: the persisted source of truth is `factoryTransactions`
 * (deposits) + `deliveries` (deposit-funded/over-delivery) + overloading
 * settlement decisions. Balances are always recomputed from those records so a
 * single KG can never be counted twice.
 * ========================================================================== */

export type DepositLedgerRowType = 'deposit' | 'delivery' | 'settlement'

export interface DepositLedgerRow {
  id: string
  date: string
  factoryId: string
  factory: string
  type: DepositLedgerRowType
  referenceNo: string
  /** Gross deposit quantity posted on a deposit row. */
  depositQtyMt: number
  /** Deposit-funded portion of a delivery (excludes the over-delivery carve-out). */
  deliveryDeductionMt: number
  /** Portion of a deposit diverted to clear deducted-from-next-deposit overloading. */
  overloadingDeductionMt: number
  /** Quantity settled by a separate (cash) settlement row. */
  settlementMt: number
  /** Running available balance after this row, per the reconciliation formula. */
  balanceMt: number
  notes: string | null
  deliveryId: string | null
  createdAt: string
  createdBy: string | null
}

export interface OverloadingLedgerEntry {
  id: string
  factoryId: string
  factory: string
  deliveryId: string | null
  deliveryReference: string | null
  date: string
  /** Over-delivery quantity identified at the time the balance went negative. */
  quantityMt: number
  settledQuantityMt: number
  remainingQuantityMt: number
  status: OverloadingStatus
  settlementType: 'separate_settlement' | 'deposit_deduction' | null
  settlementReferenceNo: string | null
  settlementDate: string | null
  depositReferenceNo: string | null
  notes: string | null
  createdAt: string
  updatedAt: string | null
}

export interface OverloadingSettlementRow {
  id: string
  factoryId: string
  factory: string
  overloadingEntryId: string
  originalReferenceNo: string
  originalDeliveryId: string | null
  date: string
  type: 'separate_settlement' | 'deposit_deduction'
  quantityMt: number
  remainingQuantityMt: number
  depositReferenceNo: string | null
  status: OverloadingStatus
  notes: string | null
}

export interface FactoryDepositSummary {
  factoryId: string
  factory: string
  grossDepositsMt: number
  deliveriesMt: number
  availableBalanceMt: number
  totalOverloadingMt: number
  overloadingPaidMt: number
  overloadingDeductedMt: number
  outstandingOverloadingMt: number
  pendingOverloadingMt: number
}

export interface DepositLedgerResult {
  factories: FactoryDepositSummary[]
  totals: FactoryDepositSummary
  ledger: DepositLedgerRow[]
  overloading: OverloadingLedgerEntry[]
  settlements: OverloadingSettlementRow[]
  /** Per-factory, per-month opening/closing breakdown (derived, idempotent). */
  monthly: FactoryMonthBalance[]
}

/**
 * One authoritative opening→closing balance breakdown for a factory in a single
 * month. Derived from the same event stream as the rest of the ledger, so the
 * dashboard, delivery recap and reports all read identical numbers.
 *
 *   closingMt = openingMt + depositsMt − deliveryDeductionsMt − overloadingDeductedMt
 *
 * `openingMt` is the previous month's verified `closingMt` (a carried-over
 * balance, NOT a new deposit). `overloadingExcessMt` is the portion of that
 * month's deliveries that exceeded the available balance and became overloading.
 */
export interface FactoryMonthBalance {
  factoryId: string
  factory: string
  /** YYYY-MM */
  month: string
  openingMt: number
  depositsMt: number
  deliveryDeductionsMt: number
  overloadingDeductedMt: number
  overloadingExcessMt: number
  closingMt: number
}

export interface OverloadingSettlementInput {
  factoryId: string
  overloadingEntryId: string
  /** Stable delivery id the decision applies to (preferred key). */
  deliveryId?: string
  type: 'paid' | 'deduct_from_next_deposit'
  settlementDate?: string
  referenceNo?: string | null
}

export interface DepositAuditEntry {
  id: string
  depositId: string
  referenceNo: string
  action: 'created' | 'edited' | 'deleted'
  field: string
  previousValue: string
  newValue: string
  editedBy: string
  editedAt: string
  reason: string | null
}

export interface ImportIssue {
  row: number
  field: string
  message: string
  severity: 'error' | 'warning'
}

export interface ImportResult {
  imported: number
  updated: number
  skipped: number
  issues: ImportIssue[]
  deliveries: Delivery[]
}

export interface FactorySummary {
  factory: string
  quantityMt: number
  trips: number
  buyers: number
  contributionPct: number
  averageDailyMt: number
  lastDelivery: string
  buyerSplit: Array<{ buyer: string; quantityMt: number }>
}

export interface BuyerSummary {
  buyer: string
  quantityMt: number
  trips: number
  factories: number
  contributionPct: number
  averagePerTripMt: number
  lastDelivery: string
  factorySplit: Array<{ factory: string; quantityMt: number }>
}

export interface DailySummary {
  date: string
  quantityMt: number
  trips: number
  cumulativeMt: number
}

export interface WeeklySummary {
  week: number
  label: string
  quantityMt: number
  trips: number
  targetMt: number
  achievementPct: number
}

export interface MonthlySummary {
  month: string
  label: string
  quantityMt: number
  trips: number
  targetMt: number
  achievementPct: number
}

export interface LogisticsSummary {
  trips: number
  quantityMt: number
  averageMtPerTrip: number
  uniqueTrucks: number
  averageTripsPerTruck: number
  maxTripMt: number
  minTripMt: number
  truckingCostIdr: number
  truckingCostCoveragePct: number
  costPerMt: number | null
  byOrigin: Array<{ origin: string; quantityMt: number; trips: number }>
  byTruck: Array<{ truck: string; quantityMt: number; trips: number; averageMt: number }>
}

export interface FinancialSummary {
  purchaseValueIdr: number
  purchaseQuantityMt: number
  weightedPurchaseCostPerMt: number | null
  salesValueIdr: number
  salesCoveragePct: number
  grossProfitIdr: number | null
  grossProfitPerMt: number | null
  truckingExpenseIdr: number
  truckingCoveragePct: number
  operationalExpenseIdr: number
  operationalCoveragePct: number
  netProfitIdr: number | null
  netProfitPerMt: number | null
  profitMarginPct: number | null
  pricedDeliveries: number
  totalDeliveries: number
  completeCostDeliveries: number
}

export interface DataQualitySummary {
  totalRecords: number
  exactDuplicates: number
  potentialDuplicates: number
  missingBuyer: number
  missingTruck: number
  missingSupplier: number
  missingFinancial: number
  quantityOutliers: number
  reconciliationIssues: number
  qualityScore: number
  issues: Array<{
    id: string
    type: string
    severity: 'high' | 'medium' | 'low'
    title: string
    detail: string
    recordIds: string[]
  }>
}