# Mahaka Operations

**Mahaka Gama Borneo — PKS Logistics & Operations Management System**

A premium, local-first operations dashboard for managing Palm Kernel Shell (PKS)
logistics: truck deliveries, factory deposits, overloading settlement, third-party
procurement (PUD), and container shipment tracking — all under the
**Midnight Enterprise** dark design system.

---

## Features

- **Executive Dashboard** — live KPIs, daily volume, buyer distribution, factory
  ranking and recent transactions, scoped by month.
- **Truck Deliveries** — single and multi-truck parent deliveries, automatic
  reference-code generation, full edit history, and factory deposit deductions.
- **Factory Deposits** — deposits with opening/closing balances, monthly
  carry-over, and a unified balance engine shared across every module.
- **Overloading** — automatic over-delivery detection with Pending / Paid /
  Deduct-from-Next-Deposit settlement that never double-deducts.
- **PUD Procurement** — fully independent third-party ledger (own supplier and
  price; never touches direct factory deposits).
- **Container Management** — custom expeditions saved to Master Data, inline
  status dropdowns, and monthly carry-over of incomplete containers with a single
  permanent record per container.
- **Master Data** — factories, buyers, suppliers, truck plates, drivers,
  expeditions, origins and product types.
- **Analytics & Reports** — PDF and Excel/CSV exports reconciled to the same
  balance engine the dashboard uses.

Quantities are stored in MT internally and displayed in KG at the UI boundary, so
all balances stay exact.

---

## Tech Stack

- **React 19** + **TypeScript**
- **Vite 8** (build tool / dev server)
- **Tailwind CSS** (styling)
- **Recharts** (charts)
- **exceljs**, **jspdf** + **jspdf-autotable** (exports)
- **@supabase/supabase-js** (optional cloud sync)
- **oxlint** (linting), **tsx** + Node's test runner (tests)

---

## Project Structure

```
.
├── index.html
├── package.json
├── postcss.config.js
├── tailwind.config.js
├── tsconfig*.json
├── vite.config.ts
├── public/                 # static assets (logo, favicon)
├── src/
│   ├── main.tsx            # entry point
│   ├── App.tsx             # shell, navigation, month selector
│   ├── index.css           # design tokens / Tailwind layers
│   ├── components/         # UI primitives, DataTable, charts, dropdowns
│   ├── hooks/useDataset.ts # local-first state + optional Supabase sync
│   ├── lib/                # pure calculation engines (deposit ledger, PUD,
│   │                       #   containers, reference codes, reporting, exports)
│   ├── data/               # reference snapshot (master data seed)
│   ├── pages/              # one module per page
│   └── types.ts            # shared domain types
├── supabase/schema.sql     # optional cloud schema (JSONB document model)
└── test/                   # node:test suites (*.mts)
```

---

## Prerequisites

- **Node.js 20+** (developed on Node 22)
- npm
- (Optional) A Supabase project for cloud sync

---

## Installation

```bash
npm install
```

---

## Environment Variables

The app runs fully local-first with **no** environment variables required.

To enable optional Supabase cloud sync:

1. Copy the example file:
   ```bash
   cp .env.example .env.local
   ```
2. Fill in your project's **public** values:
   - `VITE_SUPABASE_URL` — your project URL
   - `VITE_SUPABASE_ANON_KEY` — your **anon/public** key

> **Security:** Only the anon (public) key belongs in frontend code. **Never**
> place a `service_role` key or any privileged secret in `.env*` or source files.
> `.env*` is git-ignored.

---

## Supabase Configuration (Optional)

Cloud sync stores the full workspace as a single JSONB document in
`public.datasets` (id = `primary`). The client calculation engines are unchanged;
Supabase is only a cloud source of truth.

1. Create a Supabase project.
2. Run `supabase/schema.sql` in the Supabase SQL editor.
3. Set the environment variables above and restart the dev server.

The schema file also documents an optional normalized relational model for teams
that outgrow the single-document approach. No database is created, migrated, or
modified by this repository.

---

## Local Development

```bash
npm run dev
```

Open the printed URL (default http://localhost:5173).

---

## Production Build

```bash
npm run build     # tsc -b && vite build  → dist/
npm run preview   # preview the production build locally
```

---

## Testing & Linting

```bash
npm test          # runs all node:test suites in test/
npm run lint      # oxlint
```

---

## Security Notes

- No real credentials, tokens, or private operational datasets are committed.
- Secrets live only in git-ignored `.env*` files; `.env.example` has placeholders.
- The reference snapshot in `src/data/` contains master data (factory/buyer names)
  and a single sample deposit used to seed a new workspace — not customer
  operational records.
- If you previously committed real credentials to any repository, rotate them.

---

## License

Private — internal use by Mahaka Gama Borneo.