import { Router, type NextFunction, type Request, type Response } from "express";
import config from "@/config/index";
import AsyncHandler from "../../middleware/asyncHandler";
import { RequireDeveloper } from "../../middleware/auth";
import { BodyString, WantsJson } from "@/helpers/http";
import { ResolvePublicBaseUrl } from "../../utils/network";
import { DevUrlScheme } from "../../utils/dev-tls";
import { GetErrorMessage } from "../../helpers/error";
import { GetBaleSupportChatId, SetBaleSupportChatId } from "../../utils/settings";
import { NormalizeBaleChatId } from "../../utils/expert-access";
import {
  BaleSendError,
  GetBaleWebhookStatus,
  IsBaleConfigured,
  ListBaleMessagesPaged,
  ListBaleUsersPaged,
  ParseBaleMessageQuery,
  ParseBaleUserQuery,
  RegisterBaleWebhook,
  SendBaleMessage,
  SyncBaleMessenger,
} from "../../utils/bale";

/** Builds the public base URL used for Bale webhook registration. */
function PublicBase(req: Request): string {
  return config.publicUrl || ResolvePublicBaseUrl(req, config.publicUrl, config.port, DevUrlScheme(config.devHttps));
}

/** Blocks Bale routes when the bot token is not configured. */
async function RequireBot(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (!(await IsBaleConfigured())) {
    const message = "ابتدا توکن ربات بله را در تنظیمات پنل ذخیره کنید.";
    if (WantsJson(req)) {
      res.status(403).json({ ok: false, message });
      return;
    }
    req.session.flash = { type: "error", message };
    res.redirect("/developer/settings");
    return;
  }
  next();
}

/** Registers all developer Bale messenger routes. */
export function CreateBaleRoutes(): Router {
  const router = Router();

  router.get(
    "/developer/bale-messenger/users",
    RequireDeveloper,
    RequireBot,
    AsyncHandler(async (req, res) => {
      const query = ParseBaleUserQuery({
        q: req.query.q,
        phone: req.query.phone,
        chatId: req.query.chatId,
        step: req.query.step,
        page: req.query.usersPage ?? req.query.page,
        limit: req.query.usersLimit ?? req.query.limit,
      });
      res.json({ ok: true, ...(await ListBaleUsersPaged(query)) });
    })
  );

  router.get(
    "/developer/bale-messenger/messages",
    RequireDeveloper,
    RequireBot,
    AsyncHandler(async (req, res) => {
      const query = ParseBaleMessageQuery({
        direction: req.query.direction,
        status: req.query.status,
        chatId: req.query.chatId,
        q: req.query.q,
        hideCommands: req.query.hideCommands ?? "1",
        page: req.query.page,
        limit: req.query.limit,
      });
      res.json({ ok: true, ...(await ListBaleMessagesPaged(query)) });
    })
  );

  router.get(
    "/developer/bale-messenger",
    RequireDeveloper,
    RequireBot,
    AsyncHandler(async (req, res) => {
      const query = ParseBaleMessageQuery({
        direction: req.query.direction,
        status: req.query.status,
        chatId: req.query.chatId,
        q: req.query.q,
        hideCommands: req.query.hideCommands ?? "1",
        page: req.query.page,
        limit: req.query.limit,
      });
      const history = await ListBaleMessagesPaged(query);
      const usersQuery = ParseBaleUserQuery({
        page: req.query.usersPage,
        limit: req.query.usersLimit,
      });
      const users = await ListBaleUsersPaged(usersQuery);
      const support = await GetBaleSupportChatId();
      const base = PublicBase(req);
      const webhook = await GetBaleWebhookStatus(base);

      res.render("bale-messenger", {
        title: "پیام‌رسان بله",
        page: "bale-messenger",
        history,
        users,
        supportChatId: support,
        webhook,
        publicBaseUrl: base,
        filters: {
          direction: query.direction || "",
          status: query.status || "",
          chatId: query.chatId || "",
          q: query.q || "",
          hideCommands: query.hideCommands,
        },
        userFilters: {
          q: usersQuery.q || "",
          phone: usersQuery.phone || "",
          chatId: usersQuery.chatId || "",
          step: usersQuery.step || "",
        },
      });
    })
  );

  router.post(
    "/developer/bale-messenger/support-account",
    RequireDeveloper,
    RequireBot,
    AsyncHandler(async (req, res) => {
      const clear = BodyString(req, "clear") === "1";
      const raw = NormalizeBaleChatId(BodyString(req, "supportChatId"));
      const support = clear ? "" : raw;
      await SetBaleSupportChatId(support);
      const message = support
        ? "شناسه حساب پشتیبانی ذخیره شد. پیام‌های دریافتی مشتریان از طریق ربات به این حساب ارسال می‌شوند."
        : "شناسه حساب پشتیبانی پاک شد.";
      if (WantsJson(req)) {
        res.json({ ok: true, message, supportChatId: support });
        return;
      }
      req.session.flash = { type: "ok", message };
      res.redirect("/developer/bale-messenger");
    })
  );

  router.post(
    "/developer/bale-messenger/send",
    RequireDeveloper,
    RequireBot,
    AsyncHandler(async (req, res) => {
      const chat = BodyString(req, "chatId").trim();
      const text = BodyString(req, "text").trim();

      if (!chat || !text) {
        const message = "شناسه گفتگو و متن پیام الزامی است.";
        if (WantsJson(req)) {
          res.status(400).json({ ok: false, message });
          return;
        }
        req.session.flash = { type: "error", message };
        res.redirect("/developer/bale-messenger");
        return;
      }

      try {
        const item = await SendBaleMessage({ chatId: chat, text, sentBy: req.session.user });
        const message = "پیام در بله ارسال شد.";
        if (WantsJson(req)) {
          res.json({ ok: true, message, item });
          return;
        }
        req.session.flash = { type: "ok", message };
      } catch (err) {
        const message = GetErrorMessage(err, "ارسال پیام انجام نشد.");
        if (WantsJson(req)) {
          res.status(400).json({ ok: false, message, item: err instanceof BaleSendError ? err.item : null });
          return;
        }
        req.session.flash = { type: "error", message };
      }

      res.redirect("/developer/bale-messenger");
    })
  );

  router.post(
    "/developer/bale-messenger/webhook",
    RequireDeveloper,
    RequireBot,
    AsyncHandler(async (req, res) => {
      const base = PublicBase(req);
      try {
        const registered = await RegisterBaleWebhook(base);
        const webhook = await GetBaleWebhookStatus(base);
        const message = `Webhook بله ثبت شد: ${registered.url}`;
        if (WantsJson(req)) {
          res.json({ ok: true, message, webhook, url: registered.url });
          return;
        }
        req.session.flash = { type: "ok", message };
      } catch (err) {
        const message = GetErrorMessage(err, "ثبت webhook انجام نشد.");
        if (WantsJson(req)) {
          res.status(400).json({ ok: false, message });
          return;
        }
        req.session.flash = { type: "error", message };
      }
      res.redirect("/developer/bale-messenger");
    })
  );

  router.post(
    "/developer/bale-messenger/sync",
    RequireDeveloper,
    RequireBot,
    AsyncHandler(async (req, res) => {
      try {
        const base = PublicBase(req);
        const result = await SyncBaleMessenger(base);
        const parts: string[] = [];
        if (result.users.merged > 0) {
          parts.push(`${result.users.merged.toLocaleString("fa-IR")} کاربر تکراری ادغام شد.`);
        }
        if (result.users.created > 0 || result.users.updated > 0) {
          parts.push(
            `${result.users.total.toLocaleString("fa-IR")} کاربر بله (${result.users.created.toLocaleString("fa-IR")} جدید، ${result.users.updated.toLocaleString("fa-IR")} به‌روزرسانی).`
          );
        } else {
          parts.push("فهرست کاربران بله به‌روزرسانی شد.");
        }
        if (result.webhook.active) {
          parts.push("Webhook فعال است.");
        } else if (result.webhook.publicUrlRequired) {
          parts.push("PUBLIC_URL را تنظیم کنید تا webhook فعال شود.");
        }
        const message = parts.join(" ");
        if (WantsJson(req)) {
          res.json({ ok: true, message, users: result.users, webhook: result.webhook });
          return;
        }
        req.session.flash = { type: "ok", message };
      } catch (err) {
        const message = GetErrorMessage(err, "به‌روزرسانی پیام‌های دریافتی انجام نشد.");
        if (WantsJson(req)) {
          res.status(400).json({ ok: false, message });
          return;
        }
        req.session.flash = { type: "error", message };
      }
      res.redirect("/developer/bale-messenger");
    })
  );

  return router;
}
