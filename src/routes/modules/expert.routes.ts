import { Router } from "express";
import asyncHandler from "../../middleware/asyncHandler";
import { RequireExpert, RequireStaff } from "../../middleware/auth";
import { DidarUser } from "../../models/didar-user";
import { ToEnglishDigits } from "../../utils/password";
import {
  ExpertHasPanelAccess,
  SerializeExpert,
} from "../../utils/expert-access";
import { ListExpertDeals, GetExpertDeal } from "../../utils/expert-deals";
import { LoadDealWorkspace, UpdateDealOrder, IssueDealDocument, DocumentKindFrom } from "../../utils/deal-workspace";
import { ListCatalog, DealStatusLabel, DealStatusClass, FaNumber } from "../../utils/purchase-request";
import { InvoiceKindClass } from "../../utils/didar-invoice";
import { GetErrorMessage, HttpError } from "../../utils/http-error";
import { BodyString, BodyValue } from "@/helpers/http";
import { FinishDealAction } from "../helpers/respond";

/** Registers expert panel, deal workspace, and staff catalog routes. */
export function CreateExpertRoutes(): Router {
  const router = Router();

  router.get(
    "/expert",
    RequireExpert,
    asyncHandler(async (req, res) => {
      const sessionUser = req.session.user;
      if (!sessionUser) {
        res.redirect("/login");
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
      const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
      const status = (["open", "won"] as const).find((value) => value === req.query.status) || "";
      const q = ToEnglishDigits(String(req.query.q || "")).trim().slice(0, 80);
      const result = await ListExpertDeals(expert, { page, status, q });

      res.render("expert", {
        title: "معاملات من",
        page: "expert",
        deals: result.rows,
        pagination: {
          page: result.page,
          perPage: result.perPage,
          total: result.total,
          totalPages: result.totalPages,
        },
        DealStatusLabel,
        DealStatusClass,
        FaNumber,
        stats: result.stats,
        filter: { status, q },
      });
    })
  );

  router.get(
    "/expert/deals/:id",
    RequireExpert,
    asyncHandler(async (req, res) => {
      const sessionUser = req.session.user;
      if (!sessionUser) {
        res.redirect("/login");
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
      const deal = await GetExpertDeal(String(req.params.id || ""), expert);
      if (!deal) {
        throw new HttpError("معامله یافت نشد.", 404);
      }

      res.render("expert-deal", {
        title: (deal.didar && deal.didar.title) || "جزئیات معامله",
        page: "expert",
        deal,
        InvoiceKindClass,
        FaNumber,
        canManageDeal: true,
        dealWorkspace: {
          roleLabel: "پنل کارشناس",
          backHref: "/expert",
          backLabel: "بازگشت به معاملات",
          catalogUrl: "/staff/catalog",
          itemsAction: `/expert/deals/${deal.id}/items`,
          invoiceAction: `/expert/deals/${deal.id}/invoices`,
        },
      });
    })
  );

  router.get(
    "/staff/catalog",
    RequireStaff,
    asyncHandler(async (req, res) => {
      const q = ToEnglishDigits(String(req.query.q || "")).trim();
      const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
      const catalog = await ListCatalog(q, page);
      res.json({ ok: true, ...catalog });
    })
  );

  router.post(
    "/expert/deals/:id/items",
    RequireExpert,
    asyncHandler(async (req, res) => {
      const sessionUser = req.session.user;
      const redirectTo = `/expert/deals/${encodeURIComponent(String(req.params.id || ""))}`;
      if (!sessionUser) {
        FinishDealAction(req, res, false, "لطفاً وارد حساب کاربری خود شوید.", "/login");
        return;
      }
      const expert = await DidarUser.findById(sessionUser.id).lean();
      if (!expert || !(await ExpertHasPanelAccess(String(expert._id || sessionUser.id)))) {
        FinishDealAction(req, res, false, "دسترسی کارشناس معتبر نیست.", "/login");
        return;
      }
      const deal = await GetExpertDeal(String(req.params.id || ""), expert);
      if (!deal) {
        FinishDealAction(req, res, false, "معامله یافت نشد.", "/expert");
        return;
      }
      try {
        await UpdateDealOrder(deal.id, BodyValue(req, "items"));
        FinishDealAction(req, res, true, "اقلام سفارش در دیدار به‌روز شد.", redirectTo);
      } catch (err) {
        FinishDealAction(req, res, false, GetErrorMessage(err, "ویرایش سفارش انجام نشد."), redirectTo);
      }
    })
  );

  router.post(
    "/expert/deals/:id/invoices",
    RequireExpert,
    asyncHandler(async (req, res) => {
      const sessionUser = req.session.user;
      const redirectTo = `/expert/deals/${encodeURIComponent(String(req.params.id || ""))}`;
      if (!sessionUser) {
        FinishDealAction(req, res, false, "لطفاً وارد حساب کاربری خود شوید.", "/login");
        return;
      }
      const expert = await DidarUser.findById(sessionUser.id).lean();
      if (!expert || !(await ExpertHasPanelAccess(String(expert._id || sessionUser.id)))) {
        FinishDealAction(req, res, false, "دسترسی کارشناس معتبر نیست.", "/login");
        return;
      }
      const deal = await GetExpertDeal(String(req.params.id || ""), expert);
      if (!deal) {
        FinishDealAction(req, res, false, "معامله یافت نشد.", "/expert");
        return;
      }
      try {
        const kind = DocumentKindFrom(BodyValue(req, "kind"));
        await IssueDealDocument(deal.id, kind, expert, {
          expireDays: Number(BodyValue(req, "expireDays")),
          note: BodyString(req, "note"),
          items: BodyValue(req, "items"),
        });
        FinishDealAction(req, res, true, kind === "invoice" ? "فاکتور در دیدار صادر شد." : "پیش‌فاکتور در دیدار صادر شد.", redirectTo);
      } catch (err) {
        FinishDealAction(req, res, false, GetErrorMessage(err, "صدور سند انجام نشد."), redirectTo);
      }
    })
  );

  return router;
}
