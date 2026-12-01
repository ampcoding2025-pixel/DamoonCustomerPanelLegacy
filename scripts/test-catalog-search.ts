// Run: npx tsx scripts/test-catalog-search.ts
import assert from "node:assert";
import { PageCatalogProducts } from "../src/utils/product-catalog";

const docs = [
  { Id: "catalog:1", Title: "شير برقي", Code: "1", Unit: "عدد" },
  { Id: "catalog:2", Title: "لوله", Code: "22" },
  { Id: "catalog:3", Title: "شير دستي", Code: "3" },
];

docs.push({ Id: "catalog:4", Title: "EVR 10", Code: "4", GroupTitle: "شیر برقی", CategoryTitle: "شیرآلات" });
docs.push({ Id: "catalog:5", Title: "1122201", Code: "1122201", CategoryTitle: "شیرآلات" });
const yeh = PageCatalogProducts(docs, "شیر", 1, 40);
assert.equal(yeh.total, 2);
assert.deepEqual(yeh.products.map((product) => product.code).sort(), ["1", "3"]);

const namedFirst = PageCatalogProducts(docs, "", 1, 10);
assert.equal(namedFirst.products[0].code === "1122201", false);

const page = PageCatalogProducts(docs, "", 2, 3);
assert.equal(page.products.length, 2);
assert.equal(page.done, true);
assert.equal(page.total, 5);

console.log("catalog search: OK");
