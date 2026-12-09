import { Router } from "express";
import { CreateAuthRoutes } from "./modules/auth.routes";
import { CreatePanelRoutes } from "./modules/panel.routes";
import { CreateCatalogRoutes } from "./modules/catalog.routes";
import { CreatePurchaseRoutes } from "./modules/purchase.routes";
import { CreateCustomerRoutes } from "./modules/customer.routes";
import { CreateAccountRoutes } from "./modules/account.routes";
import { CreateExpertRoutes } from "./modules/expert.routes";
import { CreateDeveloperRoutes } from "./modules/developer.routes";
import { CreateSettingsRoutes } from "./modules/settings.routes";
import { CreateBaleRoutes } from "./modules/bale.routes";
import { CreateWebhookLogRoutes } from "./modules/webhook-logs.routes";
import { CreateSmsRoutes } from "./modules/sms.routes";
import { CreatePaymentRoutes } from "./modules/payments.routes";
import { CreateDocsRoutes } from "./modules/docs.routes";
import { CreatePersonaRoutes } from "./modules/persona.routes";

const router = Router();

router.use(CreateBaleRoutes());
router.use(CreateWebhookLogRoutes());
router.use(CreateSmsRoutes());
router.use(CreatePaymentRoutes());
router.use(CreateDocsRoutes());
router.use(CreatePersonaRoutes());
router.use(CreateAuthRoutes());
router.use(CreatePanelRoutes());
router.use(CreateCatalogRoutes());
router.use(CreatePurchaseRoutes());
router.use(CreateCustomerRoutes());
router.use(CreateAccountRoutes());
router.use(CreateExpertRoutes());
router.use(CreateDeveloperRoutes());
router.use(CreateSettingsRoutes());

export default router;
