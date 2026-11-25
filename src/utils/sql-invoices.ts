import sql from "mssql";
import { ConnectSql } from "../db/sqlserver";

export type SqlInvoice = {
  id: string;
  dealId: string;
  code: string;
  date: string;
  amount: number;
  quotationNumber: string;
  fiscalYear: string;
  issuedAt: Date | null;
  paidAmount: number | null;
  settled: boolean | null;
  partyCode: string;
};

/** IDs must come from the signed-in customer's authorized orders, never query parameters. */
export async function LoadSqlInvoices(authorizedDealIds: string[]): Promise<SqlInvoice[]> {
  const ids = [...new Set(authorizedDealIds.filter(id => /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)))];
  if (!ids.length) return [];
  const pool = await ConnectSql();
  const result = await pool.request()
    .input("dealIds", sql.NVarChar(sql.MAX), JSON.stringify(ids))
    .query<SqlInvoice>(`
      WITH links AS (
        SELECT DISTINCT l.DidarDealId, l.SepidarQuote, l.LinkStatus,
          f.SheetYear, NULLIF(LTRIM(RTRIM(f.SepidarCustomerCode)), '') AS partyCode
        FROM dbo.vSheetLinks l
        LEFT JOIN dbo.vSheetRaw r ON r.SheetName = l.SheetName AND r.RowKey = l.RowKey
          AND r.DeletedAt IS NULL
        LEFT JOIN dbo.MojavezErsalFields f ON f.SheetId = r.SheetId AND f.RowKey = r.RowKey
          AND f.DeletedAt IS NULL
      )
      SELECT DISTINCT CONVERT(varchar(30), i.InvoiceId) AS id,
        CONVERT(varchar(36), l.DidarDealId) AS dealId,
        CONVERT(varchar(30), i.Number) AS code, i.ShamsiDate AS date,
        i.NetPrice AS amount, CONVERT(varchar(30), i.QuotationNumber) AS quotationNumber,
        i.ShamsiYear AS fiscalYear, i.DocDate AS issuedAt, i.PartyCode AS partyCode,
        CAST(NULL AS decimal(28, 4)) AS paidAmount, CAST(NULL AS bit) AS settled
      FROM links l
      JOIN OPENJSON(@dealIds) authorized ON l.DidarDealId = TRY_CONVERT(uniqueidentifier, authorized.value)
      JOIN dbo.vSepidarInvoices i ON i.QuotationNumber = TRY_CONVERT(bigint, l.SepidarQuote)
      JOIN dbo.vSepidarQuotations q ON q.Number = i.QuotationNumber
        AND q.ShamsiYear = i.ShamsiYear AND q.PartyCode = i.PartyCode
      WHERE l.LinkStatus = 'resolved'
        AND (l.SheetYear IS NULL OR l.SheetYear = TRY_CONVERT(int, q.ShamsiYear))
        AND (l.partyCode IS NULL OR l.partyCode = q.PartyCode)
        -- Use the source order's year and accounting party to distinguish repeated quote numbers.
        -- Legacy links without that context must still be globally unambiguous.
        AND ((l.SheetYear IS NOT NULL AND l.partyCode IS NOT NULL)
          OR (SELECT COUNT(*) FROM dbo.vSepidarQuotations otherQuote
            WHERE otherQuote.Number = i.QuotationNumber) = 1)
        AND NOT EXISTS (SELECT 1 FROM links otherLink
          WHERE TRY_CONVERT(bigint, otherLink.SepidarQuote) = i.QuotationNumber
            AND otherLink.DidarDealId <> l.DidarDealId
            AND (otherLink.SheetYear IS NULL OR otherLink.SheetYear = TRY_CONVERT(int, q.ShamsiYear))
            AND (otherLink.partyCode IS NULL OR otherLink.partyCode = q.PartyCode))
      ORDER BY date DESC, id DESC
    `);
  return result.recordset;
}

/** Resolve accounting accounts through owned deals, then list their invoices without requiring a delivery-sheet link for every invoice. */
export async function LoadCustomerSqlInvoices(authorizedDealIds: string[], companyId: string): Promise<SqlInvoice[]> {
  const linked = await LoadSqlInvoices(authorizedDealIds);
  if (!linked.length || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(companyId)) return linked;
  const codes = [...new Set(linked.map(invoice => invoice.partyCode))];
  const pool = await ConnectSql();
  const result = await pool.request()
    .input("partyCodes", sql.NVarChar(sql.MAX), JSON.stringify(codes))
    .input("ownedDeals", sql.NVarChar(sql.MAX), JSON.stringify(authorizedDealIds))
    .input("companyId", sql.UniqueIdentifier, companyId)
    .query<SqlInvoice>(`
      SELECT CONVERT(varchar(30), i.InvoiceId) AS id, '' AS dealId,
        CONVERT(varchar(30), i.Number) AS code, i.ShamsiDate AS date, i.NetPrice AS amount,
        CONVERT(varchar(30), i.QuotationNumber) AS quotationNumber,
        i.ShamsiYear AS fiscalYear, i.DocDate AS issuedAt, i.PartyCode AS partyCode,
        CAST(NULL AS decimal(28, 4)) AS paidAmount, CAST(NULL AS bit) AS settled
      FROM dbo.vSepidarInvoices i
      JOIN OPENJSON(@partyCodes) codes ON i.PartyCode = codes.value
      WHERE EXISTS (
        SELECT 1 FROM dbo.vSheetLinks ownLink
        JOIN OPENJSON(@ownedDeals) owned ON ownLink.DidarDealId = TRY_CONVERT(uniqueidentifier, owned.value)
        JOIN dbo.vDeals ownDeal ON ownDeal.DealId = ownLink.DidarDealId AND ownDeal.CompanyId = @companyId
        JOIN dbo.vSheetRaw source ON source.SheetName = ownLink.SheetName AND source.RowKey = ownLink.RowKey AND source.DeletedAt IS NULL
        JOIN dbo.MojavezErsalFields ownFields ON ownFields.SheetId = source.SheetId AND ownFields.RowKey = source.RowKey AND ownFields.DeletedAt IS NULL
        WHERE ownLink.LinkStatus = 'resolved' AND LTRIM(RTRIM(ownFields.SepidarCustomerCode)) = i.PartyCode
      ) AND NOT EXISTS (
        SELECT 1 FROM dbo.vSheetLinks l
        JOIN dbo.vDeals d ON d.DealId = l.DidarDealId
        JOIN dbo.vSheetRaw r ON r.SheetName = l.SheetName AND r.RowKey = l.RowKey AND r.DeletedAt IS NULL
        JOIN dbo.MojavezErsalFields f ON f.SheetId = r.SheetId AND f.RowKey = r.RowKey AND f.DeletedAt IS NULL
        WHERE l.LinkStatus = 'resolved' AND LTRIM(RTRIM(f.SepidarCustomerCode)) = i.PartyCode
          AND d.CompanyId IS NOT NULL AND d.CompanyId <> @companyId
      )
      ORDER BY i.DocDate DESC, i.InvoiceId DESC
    `);
  const linkedById = new Map(linked.map(invoice => [invoice.id, invoice]));
  const all = new Map(linked.map(invoice => [invoice.id, { ...invoice, paidAmount: null, settled: null }]));
  for (const invoice of result.recordset) {
    all.set(invoice.id, { ...invoice, dealId: linkedById.get(invoice.id)?.dealId || "", paidAmount: null, settled: null });
  }
  return [...all.values()].sort((a, b) => b.date.localeCompare(a.date) || b.code.localeCompare(a.code));
}

export type SqlInvoiceItem = { invoiceId: string; code: string; title: string; quantity: number; total: number };

/** Invoice IDs must come from LoadSqlInvoices after customer authorization. */
export async function LoadSqlInvoiceItems(invoices: SqlInvoice[]): Promise<SqlInvoiceItem[]> {
  const ids = [...new Set(invoices.map(invoice => invoice.id))];
  if (!ids.length) return [];
  const pool = await ConnectSql();
  const result = await pool.request().input("invoiceIds", sql.NVarChar(sql.MAX), JSON.stringify(ids))
    .query<SqlInvoiceItem>(`
      SELECT CONVERT(varchar(30), item.InvoiceId) AS invoiceId, item.ItemCode AS code,
        item.ItemTitle AS title, item.Qty AS quantity, item.NetPrice AS total
      FROM dbo.SepidarInvoiceItems item
      JOIN OPENJSON(@invoiceIds) authorized ON item.InvoiceId = TRY_CONVERT(bigint, authorized.value)
      ORDER BY item.InvoiceId, item.InvoiceItemId
    `);
  return result.recordset;
}
