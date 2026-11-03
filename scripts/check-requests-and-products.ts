// Run: npx tsx scripts/check-requests-and-products.ts — self-check for upload validation, Persian search and file product sync.
import { MAX_CART_QTY, ParseQty } from "../src/client/cart";
import assert from "node:assert";
import { AssertPurchaseFile, ResolvePurchaseMime } from "../src/utils/purchase-files";
import { PersianLooseSource } from "../src/utils/didar-grid-query";
import { ManualItemsNote, MANUAL_ITEMS_LIMIT } from "../src/utils/purchase-request";
import ExcelJS from "exceljs";
import { CatalogToProductDocs, ParseCatalogSheet, SearchProductCatalog, type CatalogCategory } from "../src/utils/product-catalog";

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]);
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d]);
const pdf = Buffer.from("%PDF-1.7");
const ok = (name: string, mimetype: string, buffer: Buffer) => AssertPurchaseFile({ originalname: name, mimetype, size: buffer.length, buffer });
const rejects = (name: string, mimetype: string, buffer: Buffer) => assert.throws(() => ok(name, mimetype, buffer), name);

assert.equal(ok("a.JPG", "image/jpeg", jpeg), "image/jpeg");
assert.equal(ok("a.jpeg", "image/jpg", jpeg), "image/jpeg");
assert.equal(ok("a.png", "image/png", png), "image/png");
assert.equal(ok("a.pdf", "application/octet-stream", pdf), "application/pdf");
rejects("a.webp", "image/webp", jpeg); // format not allowed
rejects("a.gif", "image/gif", jpeg);
rejects("a.exe", "application/pdf", pdf); // extension not allowed
rejects("a.png", "image/jpeg", png); // declared type disagrees with extension
rejects("a.pdf", "application/pdf", Buffer.from("MZ\x90\x00")); // renamed executable: signature mismatch
rejects("a.jpg", "image/jpeg", png); // PNG bytes behind a .jpg name
assert.equal(ResolvePurchaseMime({ originalname: "x.png", mimetype: "" }), "image/png");
assert.throws(() => AssertPurchaseFile({ originalname: "big.png", mimetype: "image/png", size: 6 * 1024 * 1024, buffer: png }));

assert.ok(!/\\u/.test(PersianLooseSource("شیر برقی")), "MongoDB (PCRE) rejects \\u escapes");
const rx = new RegExp(PersianLooseSource("شیر برقی"), "i");
assert.ok(rx.test("شير برقي")); // Arabic yeh typed into the data
assert.ok(rx.test("شیر‌برقی")); // ZWNJ instead of a space
assert.ok(new RegExp(PersianLooseSource("کمپرسور"), "i").test("كمپرسور")); // Arabic kaf
assert.ok(new RegExp(PersianLooseSource("a.b"), "i").test("a.b") && !new RegExp(PersianLooseSource("a.b"), "i").test("axb")); // still escaped

const tree: CatalogCategory[] = [
  {
    id: "valves", title: "شیرآلات", count: 3,
    children: [{
      id: "s1", title: "شیر برقی", count: 3,
      groups: [{
        id: "g1", title: "Sheet1", codeField: "c0", titleField: "c1",
        columns: [{ field: "c0", headerName: "کد", numeric: false }, { field: "c1", headerName: "نام محصول", numeric: false }, { field: "c2", headerName: "توضیحات", numeric: false }],
        rows: [{ c0: "100", c1: "شیر ۱", c2: "توضیح" }, { c0: "100", c1: "تکراری" }, { c1: "بدون کد" }],
      }],
    }],
  },
];
const docs = CatalogToProductDocs(tree);
assert.equal(docs.length, 1); // duplicate code and code-less row dropped
assert.deepEqual(
  { Id: docs[0].Id, Title: docs[0].Title, CategoryTitle: docs[0].CategoryTitle, SubcategoryTitle: docs[0].SubcategoryTitle, Description: docs[0].Description, source: docs[0].source },
  { Id: "catalog:100", Title: "شیر ۱", CategoryTitle: "شیرآلات", SubcategoryTitle: "شیر برقی", Description: "توضیح", source: "file" }
);
// Search results page: one row per code, matches name/category with Arabic or Persian letters, honours the limit.
const hit = SearchProductCatalog(tree, "شير");
assert.equal(hit.total, 1);
assert.deepEqual(hit.rows[0], { code: "100", title: "شیر ۱", category: "شیرآلات", subcategory: "شیر برقی", group: "Sheet1" });
assert.equal(SearchProductCatalog(tree, "شیرآلات").total, 1); // category name matches too
assert.equal(SearchProductCatalog(tree, "ناموجود").total, 0);
assert.equal(SearchProductCatalog(tree, "").rows.length, 0);
const capped = SearchProductCatalog(tree, "شیر", 0);
assert.equal(capped.total, 1);
assert.equal(capped.rows.length, 0);

// Product name comes from column 2; Excel errors never reach the UI.
const sheet = new ExcelJS.Workbook().addWorksheet("سیم و کابل");
sheet.addRow(["کد", "نام محصول", "توضیحات"]);
sheet.addRow(["8946601", "#REF!", ""]); // error pasted as text (the real file)
sheet.addRow(["8946602", { error: "#N/A" } as unknown as ExcelJS.CellValue, "x"]); // error value
sheet.addRow(["8946603", { formula: "A1", result: { error: "#REF!" } } as unknown as ExcelJS.CellValue, ""]); // broken formula
sheet.addRow(["8946604", "کابل افشان ۲×۱.۵", "#VALUE!"]);
sheet.addRow(["8946605", "", ""]);
const group = ParseCatalogSheet(sheet)!;
assert.equal(group.titleField, "c1");
const titles = group.rows.map((row) => row[group.titleField]);
assert.deepEqual(titles, ["سیم و کابل 8946601", "سیم و کابل 8946602", "سیم و کابل 8946603", "کابل افشان ۲×۱.۵", "سیم و کابل 8946605"]);
assert.ok(!JSON.stringify(group.rows).includes("#"), "no Excel error text in any cell");

// Hand-typed request items: invalid rows dropped, values clamped, list capped, bad JSON rejected.
const manual = ManualItemsNote(JSON.stringify([
  { title: "  شیر برقی  ۱/۴ ", code: "EVR3", quantity: "۲", unit: "عدد" },
  { title: "", quantity: 5 },
  { title: "لوله مسی", quantity: 0 },
  { title: "کمپرسور", quantity: 50000 },
]));
assert.equal(manual.count, 2);
assert.equal(manual.note, "اقلام واردشده به‌صورت دستی:\n۱. شیر برقی ۱/۴ (کد EVR3) — ۲ عدد\n۲. کمپرسور — ۹٬۹۹۹ عدد");
assert.equal(ManualItemsNote("").count, 0);
assert.equal(ManualItemsNote("[]").count, 0);
assert.equal(ManualItemsNote(JSON.stringify(Array.from({ length: 50 }, (_, i) => ({ title: `کالا ${i}`, quantity: 1 })))).count, MANUAL_ITEMS_LIMIT);
assert.throws(() => ManualItemsNote("{not json"));

// Typed cart quantities: Persian/Arabic digits and thousands separators, capped; decimals and text rejected.
assert.equal(ParseQty("1000"), 1000);
assert.equal(ParseQty("۱٬۰۰۰"), 1000);
assert.equal(ParseQty("١٢٠"), 120);
assert.equal(ParseQty(" 2,500 "), 2500);
assert.equal(ParseQty("0"), 0); // 0 removes the item
assert.equal(ParseQty("50000"), MAX_CART_QTY);
assert.equal(ParseQty("1.5"), null);
assert.equal(ParseQty(""), null);
assert.equal(ParseQty("abc"), null);

console.log("requests & products: OK");
