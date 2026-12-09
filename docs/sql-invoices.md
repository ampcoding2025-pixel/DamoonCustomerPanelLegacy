<!-- Documents the SQL Server invoice lookup and its data dependencies. -->
# SQL Server customer invoices

For the complete SQL inventory and backend API handover, see the [Persian migration specification](SQLSERVER-API-HANDOVER.fa.md).

The customer invoice tab (`/requests?tab=invoices`) reads `DbBase` on the SQL Server configured in `.env`. SQL credentials remain server-side. Set `SQL_SERVER_HOST`, `SQL_SERVER_DATABASE`, `SQL_SERVER_USER`, and `SQL_SERVER_PASSWORD`. Quote passwords containing `#`. Named instances such as `SQL\DBP` use instance discovery; the configured port applies only to hosts without an instance.

Order numbers are Didar deal codes, consistent with the existing customer requests. The loader accepts only deal IDs from the signed-in customer's authorized request list. An `order` filter narrows that list before querying SQL; entering another customer's code never grants access.

Mapping: `vSheetLinks.DidarDealId` → `SepidarQuote` → `vSepidarQuotations.Number` → `vSepidarInvoices.QuotationNumber`. Only `resolved` links are used, with matching invoice/quotation party and fiscal year. Join the source row through `vSheetRaw` (sheet name, row key) to `MojavezErsalFields` (sheet ID, row key) to obtain `SheetYear` and `SepidarCustomerCode`. This identifies the correct accounting document when quotation numbers repeat across fiscal years. MongoDB customer IDs are never matched to accounting customer codes. Without complete source context, only globally unique quotation numbers are accepted. Conflicting links to other deals for the same accounting party/year remain excluded. Deleted source rows are excluded.

`LoadCustomerSqlInvoices` derives accounting party codes from the customer's authorized linked deals. Full accounting-account history is included only when the source mapping belongs to the customer's MongoDB company ID and no resolved source mapping associates that accounting code with a different company. No matching by customer name is used. An order-code filter remains limited to invoices linked to that specific authorized deal. Accounts without a verified company mapping retain their directly linked invoices only.

The invoice tab, finance invoice list, dashboard invoice summaries, and purchase reports use the same account invoice source. Didar still supplies proformas (the existing recent-deal limit applies only to those). Monthly trends use the invoice's Gregorian document date (or validated Shamsi date when missing) and Tehran's Persian calendar; categories use actual Sepidar invoice items matched to catalog categories by item code, with unmatched codes classified as other. `/invoices/:id` checks the customer's invoice authorization again before loading items. Dashboard cards and finance/report tables link to this detail page.

Accounting receipts and ledger balances are unavailable in the connected DbBase schema. The invoice payload has invoice amounts and settlement *type*, not actual settlement amounts. `MojavezErsalFields.PaidAmount` and `Settled` are shipping/order summaries and are not read as accounting payment evidence. Applied payment, remaining balance and settlement status stay unknown until an actual customer ledger/receipt source is connected. No inferred credit or debt is shown. SQL lookup failures propagate rather than showing zero debt. Customer payment submissions remain declarations and do not establish accounting settlement. Completing accounting integration requires the actual receipt/ledger table or a documented customer-account API endpoint.

Validation: `npm run typecheck`; `npx tsx scripts/test-sql-invoices.ts` (read-only integration check against the configured SQL database). The integration check requires a populated database with at least one unambiguous linked invoice. No customer names, invoice contents, or credentials are printed.

Driver reference: https://github.com/tediousjs/node-mssql#input-name--type-value

Customer regression check: `npx tsx scripts/check-customer-invoices.ts CONTACT_ID --page`. This uses the actual MongoDB customer account, live Didar search with the existing synced fallback, SQL query, and complete EJS page through an ephemeral loopback HTTP server with a test-only customer session. It does not change passwords or production authentication. For the Vira test account, `--assert-vira` checks 51 account invoices totaling 118,824,196,704 IRR (including the four directly linked invoices), unknown accounting balances, and order filtering. The invoice tab loads the customer's authorized orders without fetching unrelated Didar payment/document details.

Add `--finance` to verify totals, item reports, monthly sums, and complete finance/report page renders. Pure balance edge cases: `npx tsx scripts/test-customer-finance.ts`.
