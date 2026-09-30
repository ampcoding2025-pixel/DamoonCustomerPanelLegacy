import { Router } from "express";
import asyncHandler from "../../middleware/asyncHandler";
import { RequireAuth } from "../../middleware/auth";
import { ROLES } from "../../models/member";
import { CUSTOMER_ROLE } from "../../types/user";
import { LoadProductCatalog, MatchDidarProducts, ResolveCatalogSelection } from "../../utils/product-catalog";

/** Registers the customer product catalog built from the `products/` folder. */
export function CreateCatalogRoutes(): Router {
  const router = Router();

  router.get(
    "/products",
    RequireAuth,
    asyncHandler(async (req, res) => {
      const role = req.session.user?.role;
      if (role !== CUSTOMER_ROLE && role !== ROLES.DEVELOPER) {
        res.status(403).render("error", {
          title: "دسترسی غیرمجاز",
          message: "این بخش فقط برای مشتریان باشگاه است.",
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
