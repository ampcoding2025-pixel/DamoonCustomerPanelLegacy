import { Router } from "express";
import { CreateAuthRoutes } from "./modules/auth.routes";
import { CreatePanelRoutes } from "./modules/panel.routes";
import { CreatePurchaseRoutes } from "./modules/purchase.routes";
import { CreateAccountRoutes } from "./modules/account.routes";
import { CreateExpertRoutes } from "./modules/expert.routes";
import { CreateDeveloperRoutes } from "./modules/developer.routes";
import { CreateSettingsRoutes } from "./modules/settings.routes";
import { CreateBaleRoutes } from "./modules/bale.routes";

const router = Router();

router.use(CreateBaleRoutes());
router.use(CreateAuthRoutes());
router.use(CreatePanelRoutes());
router.use(CreatePurchaseRoutes());
router.use(CreateAccountRoutes());
router.use(CreateExpertRoutes());
router.use(CreateDeveloperRoutes());
router.use(CreateSettingsRoutes());

export default router;
