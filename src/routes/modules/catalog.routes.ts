import { Router } from "express";
import asyncHandler from "../../middleware/asyncHandler";
import { RequireAuth } from "../../middleware/auth";
import { ROLES } from "../../models/member";
import { CUSTOMER_ROLE } from "../../types/user";
import { LoadProductCatalog, MatchDidarProducts, ResolveCatalogSelection, SearchProductCatalog } from "../../utils/product-catalog";
import { ToEnglishDigits } from "../../utils/password";

/** Registers the customer product catalog built from the `products/` folder. */
export function CreateCatalogRoutes(): Router {
  const router = Router();

  // Full search results in the catalog layout; the header search dropdown links here when it has more than it shows.
  router.get(
    "/products/search",
    RequireAuth,
    asyncHandler(async (req, res) => {
      const role = req.session.user?.role;
      if (role !== CUSTOMER_ROLE && role !== ROLES.DEVELOPER) {
        res.status(403).render("error", {
          title: "عدم دسترسی",
          message: "این بخش ویژه مشتریان باشگاه است.",
        });
        return;
      }

      const q = ToEnglishDigits(String(req.query.q ?? "")).trim().slice(0, 80);
      if (q.length < 2) {
        res.redirect("/products");
        return;
      }

      const categories = await LoadProductCatalog();
      const result = SearchProductCatalog(categories, q);
      const matches = await MatchDidarProducts(result.rows.map((row) => String(row.code)));

      res.render("catalog", {
        title: `جستجوی «${q}»`,
        page: "catalog",
        categories,
        selection: { category: null, subcategory: null, group: null },
        search: { q, total: result.total, shown: result.rows.length },
        searchQuery: q,
        table: result.rows.length
          ? { columns: result.columns, rows: result.rows, codeField: result.codeField, titleField: result.titleField, matches }
          : null,
      });
    })
  );

  router.get(
    "/products",
    RequireAuth,
    asyncHandler(async (req, res) => {
      const role = req.session.user?.role;
      if (role !== CUSTOMER_ROLE && role !== ROLES.DEVELOPER) {
        res.status(403).render("error", {
          title: "عدم دسترسی",
          message: "این بخش ویژه مشتریان باشگاه است.",
        });
        return;
      }

      const categories = await LoadProductCatalog();
      const selection = ResolveCatalogSelection(categories, req.query);
      const group = selection.group;
      const matches = group
        ? await MatchDidarProducts(group.rows.map((row) => String(row[group.codeField] ?? "")))
        : {};

      res.render("catalog", {
        title: group?.title || selection.subcategory?.title || selection.category?.title || "محصولات",
        page: "catalog",
        categories,
        selection,
        table: group
          ? {
              columns: group.columns,
              rows: group.rows,
              codeField: group.codeField,
              titleField: group.titleField,
              matches,
            }
          : null,
      });
    })
  );

  return router;
}
