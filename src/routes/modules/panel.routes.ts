import { Router, type Request, type Response } from "express";
import asyncHandler from "../../middleware/asyncHandler";
import config from "../../config";
import { RequireAuth } from "../../middleware/auth";
import { Member, SerializeMember } from "../../models/member";
import { DidarCustomer } from "../../models/didar-customer";
import { DidarUser } from "../../models/didar-user";
import { PanelStats } from "../../utils/panel";
import { IsDidarTrue } from "../../utils/didar-view";
import {
  ExpertHasPanelAccess,
  SerializeExpert,
} from "../../utils/expert-access";
import { ResolvedCustomerAccount, SerializeCustomer } from "../../utils/customer-access";
import { LoadCustomerInsights, TomanLabel } from "../../utils/customer-insights";
import { FaNumber } from "../../utils/purchase-request";
import { CUSTOMER_ROLE, EXPERT_ROLE } from "../../types/user";
import { FetchNewsPage } from "../../utils/news";
import { IsDebugSectionEnabledSync } from "../../utils/debug";
import { GetErrorMessage } from "../../utils/http-error";

async function RenderPanel(req: Request, res: Response): Promise<void> {
  const sessionUser = req.session.user;

  if (!sessionUser) {
    res.redirect("/login");
    return;
  }

  if (sessionUser.role === CUSTOMER_ROLE) {
    const customer = await DidarCustomer.findById(sessionUser.id).lean();
    if (!customer || !IsDidarTrue((customer as Record<string, unknown>).CanAccessToPanel)) {
      req.session.destroy(() => {
        res.redirect("/login");
      });
      return;
    }

    req.session.user = SerializeCustomer(customer);
    const account = ResolvedCustomerAccount(customer);
    res.render("customer-dashboard", {
      title: "پیشخوان",
      page: "dashboard",
      insights: await LoadCustomerInsights(sessionUser.id, String((customer as Record<string, unknown>).Id || "")),
      profileMissing: !account.deliveryAddress || !account.invoiceAddress || !account.receiverName,
      TomanLabel,
      FaNumber,
    });
    return;
  }

  if (sessionUser.role === EXPERT_ROLE) {
    if (!config.expertPanelEnabled) {
      req.session.destroy(() => {
        res.redirect("/login");
      });
      return;
    }

    const expert = await DidarUser.findById(sessionUser.id).lean();
    if (!expert || !(await ExpertHasPanelAccess(String(expert._id || sessionUser.id)))) {
      req.session.destroy(() => {
        res.redirect("/login");
      });
      return;
    }

    req.session.user = SerializeExpert(expert);
    res.redirect("/expert");
    return;
  }

  const member = await Member.findById(sessionUser.id);

  if (!member) {
    req.session.destroy(() => {
      res.redirect("/login");
    });
    return;
  }

  req.session.user = SerializeMember(member);

  res.render("panel", {
    title: "پنل",
    page: "panel",
    member: req.session.user,
    stats: await PanelStats(Member, member),
  });
}

/** Registers panel home, dashboard, and news routes. */
export function CreatePanelRoutes(): Router {
  const router = Router();

  router.get(
    "/",
    RequireAuth,
    asyncHandler(async (req, res) => {
      await RenderPanel(req, res);
    })
  );

  router.get("/dashboard", RequireAuth, (_req, res) => {
    res.redirect("/");
  });

  router.get(
    "/news",
    RequireAuth,
    asyncHandler(async (req, res) => {
      if (!IsDebugSectionEnabledSync("news")) {
        res.status(403).json({ ok: false, message: "بارگذاری زنده اخبار غیرفعال است." });
        return;
      }

      const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
      try {
        const payload = await FetchNewsPage(page);
        res.json({ ok: true, ...payload });
      } catch (err) {
        res.status(502).json({
          ok: false,
          message: GetErrorMessage(err, "اخبار دامون دریافت نشد."),
        });
      }
    })
  );

  return router;
}
