import { Router } from "express";
import AsyncHandler from "../../middleware/asyncHandler";
import { RequireDeveloper } from "../../middleware/auth";
import { BuildDeveloperDocsView } from "../../utils/developer-docs";

/** Developer documentation hub. */
export function CreateDocsRoutes(): Router {
  const router = Router();

  router.get(
    "/developer/docs",
    RequireDeveloper,
    AsyncHandler(async (req, res) => {
      const publicBaseUrl = String(res.locals.publicBaseUrl || "");
      res.render("developer-docs", {
        title: "مستندات",
        page: "developer-docs",
        docs: BuildDeveloperDocsView(publicBaseUrl),
      });
    })
  );

  return router;
}
