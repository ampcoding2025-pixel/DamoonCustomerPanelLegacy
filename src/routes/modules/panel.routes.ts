import { Router, type Request, type Response } from "express";
import asyncHandler from "../../middleware/asyncHandler";
import config from "../../config";
import { RequireAuth, RequireDeveloper } from "../../middleware/auth";
import { Member, SerializeMember } from "../../models/member";
import { DidarCustomer } from "../../models/didar-customer";
import { DidarUser } from "../../models/didar-user";
import { PanelStats } from "../../utils/panel";
import { IsDidarTrue } from "../../utils/didar-view";
import {
  ExpertHasPanelAccess,
  SerializeExpert,
} from "../../utils/expert-access";
import { SerializeCustomer } from "../../utils/customer-access";
import { CUSTOMER_ROLE, EXPERT_ROLE } from "../../types/user";
import {
  AUDIENCE_LABELS,
  CreateNotification,
  IsNotificationAudience,
  ListNotifications,
  MarkAllNotificationsRead,
  MarkNotificationRead,
  UnreadNotificationCount,
} from "../../utils/notifications";
import { FetchNewsPage } from "../../utils/news";
import { GetErrorMessage } from "../../utils/http-error";
import { BodyString } from "@/helpers/http";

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
    res.redirect("/purchase-requests");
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

/** Registers panel home, dashboard, notifications, and news routes. */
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
    "/notifications",
    RequireAuth,
    asyncHandler(async (req, res) => {
      const sessionUser = req.session.user;
      if (!sessionUser) {
        res.redirect("/login");
        return;
      }

      const items = await ListNotifications(sessionUser);
      res.render("notifications", {
        title: "اعلان‌ها",
        page: "notifications",
        notifications: items,
        audienceLabels: AUDIENCE_LABELS,
      });
    })
  );

  router.post(
    "/notifications",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const sessionUser = req.session.user;
      if (!sessionUser) {
        res.redirect("/login");
        return;
      }

      const audienceRaw = BodyString(req, "audience");
      const audience = IsNotificationAudience(audienceRaw) ? audienceRaw : "all";

      try {
        await CreateNotification({
          title: BodyString(req, "title"),
          body: BodyString(req, "body"),
          audience,
          kind: "announcement",
          createdById: sessionUser.id,
          createdByName: sessionUser.fullName,
        });
        req.session.flash = { type: "ok", message: "اعلان برای کاربران انتخاب‌شده ارسال شد." };
      } catch (err) {
        req.session.flash = {
          type: "error",
          message: GetErrorMessage(err, "ارسال اعلان انجام نشد."),
        };
      }

      res.redirect("/notifications");
    })
  );

  router.post(
    "/notifications/read-all",
    RequireAuth,
    asyncHandler(async (req, res) => {
      const sessionUser = req.session.user;
      if (!sessionUser) {
        res.status(401).json({ ok: false });
        return;
      }

      await MarkAllNotificationsRead(sessionUser);
      if (String(req.headers.accept || "").includes("application/json")) {
        res.json({ ok: true, unreadCount: 0 });
        return;
      }

      res.redirect("/notifications");
    })
  );

  router.post(
    "/notifications/:id/read",
    RequireAuth,
    asyncHandler(async (req, res) => {
      const sessionUser = req.session.user;
      if (!sessionUser) {
        res.status(401).json({ ok: false });
        return;
      }

      const item = await MarkNotificationRead(sessionUser, String(req.params.id || ""));
      const unreadCount = await UnreadNotificationCount(sessionUser);
      res.json({ ok: true, notification: item, unreadCount });
    })
  );

  router.get(
    "/news",
    RequireAuth,
    asyncHandler(async (req, res) => {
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
