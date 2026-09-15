import { Router } from "express";
import asyncHandler from "../../middleware/asyncHandler";
import { RequireAuth } from "../../middleware/auth";
import { ROLES } from "../../models/member";
import { CUSTOMER_ROLE } from "../../types/user";
import { CATALOG_DEMO_CATEGORIES, CATALOG_DEMO_PRODUCTS } from "../../utils/catalog-demo";

/** Registers the demo customer catalog page. */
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
      res.render("catalog", {
        title: "محصولات",
        page: "catalog",
        categories: CATALOG_DEMO_CATEGORIES,
        products: CATALOG_DEMO_PRODUCTS,
      });
    })
  );

  return router;
}
