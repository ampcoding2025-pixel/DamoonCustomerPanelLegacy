import { Router, type Request, type Response } from "express";
import asyncHandler from "../../middleware/asyncHandler";
import config from "../../config";
import { RequireDeveloper } from "../../middleware/auth";
import { StartDidarSync } from "../../utils/didar";
import {
  GetDeveloperSettings,
  SetRegistrationEnabled,
  SetDidarApiKey,
  SetBaleBotToken,
  SaveSepidarSettings,
  SetDebugSection,
  SetDebugModeEnabled,
} from "../../utils/settings";
import { IsDebugSectionId, DEBUG_SECTIONS } from "../../types/debug";
import { VerifyBaleBotToken } from "../../utils/bale";
import { GetErrorMessage } from "../../utils/http-error";
import { BodyString } from "@/helpers/http";
import { ParseHttpUrl } from "../helpers/request";

/** Factory for API-key save POST handlers on the settings page. */
function SaveApiKeyPost(
  field: string,
  setKey: (value: string) => Promise<unknown>,
  labels: { cleared: string; unchanged: string; tooLong: string; saved: string }
) {
  return asyncHandler(async (req: Request, res: Response) => {
    const clear = BodyString(req, "clear") === "1";
    const value = BodyString(req, field).trim();

    if (clear) {
      await setKey("");
      req.session.flash = { type: "ok", message: labels.cleared };
      res.redirect("/developer/settings");
      return;
    }

    if (!value) {
      req.session.flash = { type: "ok", message: labels.unchanged };
      res.redirect("/developer/settings");
      return;
    }

    if (value.length > 256) {
      req.session.flash = { type: "error", message: labels.tooLong };
      res.redirect("/developer/settings");
      return;
    }

    await setKey(value);
    req.session.flash = { type: "ok", message: labels.saved };
    res.redirect("/developer/settings");
  });
}

/** Registers developer settings and Didar sync configuration routes. */
export function CreateSettingsRoutes(): Router {
  const router = Router();

  router.get(
    "/developer/settings",
    RequireDeveloper,
    asyncHandler(async (_req, res) => {
      res.render("settings", {
        title: "تنظیمات پنل",
        page: "settings",
        settings: await GetDeveloperSettings(),
      });
    })
  );

  router.post("/developer/settings/password", RequireDeveloper, (_req, res) => {
    res.redirect("/account");
  });

  router.post(
    "/developer/settings/didar",
    RequireDeveloper,
    SaveApiKeyPost("didarApiKey", SetDidarApiKey, {
      cleared: "کلید API دیدار پاک شد.",
      unchanged: "کلید API دیدار بدون تغییر ماند.",
      tooLong: "کلید API دیدار بیش از حد طولانی است.",
      saved: "کلید API دیدار ذخیره شد.",
    })
  );

  router.post(
    "/developer/settings/bale",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const clear = BodyString(req, "clear") === "1";
      const value = BodyString(req, "baleBotToken").trim();

      if (clear) {
        await SetBaleBotToken("");
        req.session.flash = { type: "ok", message: "توکن ربات بله پاک شد." };
        res.redirect("/developer/settings");
        return;
      }

      if (!value) {
        req.session.flash = { type: "ok", message: "توکن ربات بله بدون تغییر ماند." };
        res.redirect("/developer/settings");
        return;
      }

      if (value.length > 256) {
        req.session.flash = { type: "error", message: "توکن ربات بله بیش از حد طولانی است." };
        res.redirect("/developer/settings");
        return;
      }

      try {
        const bot = await VerifyBaleBotToken(value);
        await SetBaleBotToken(value);
        const label = bot.username ? `@${bot.username}` : bot.firstName || "ربات";
        req.session.flash = { type: "ok", message: `توکن ربات بله ذخیره شد (${label}).` };
      } catch (err) {
        req.session.flash = { type: "error", message: GetErrorMessage(err, "توکن ربات بله نامعتبر است.") };
      }

      res.redirect("/developer/settings");
    })
  );

  router.post(
    "/developer/settings/sepidar",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const clear = BodyString(req, "clear") === "1";
      const clearPassword = BodyString(req, "clearPassword") === "1";

      if (clear) {
        await SaveSepidarSettings({ clearAll: true });
        req.session.flash = { type: "ok", message: "اتصال سپیدار پاک شد." };
        res.redirect("/developer/settings");
        return;
      }

      if (clearPassword) {
        await SaveSepidarSettings({ clearPassword: true });
        req.session.flash = { type: "ok", message: "رمز عبور سپیدار پاک شد." };
        res.redirect("/developer/settings");
        return;
      }

      const rawUrl = BodyString(req, "sepidarApiUrl");
      const apiUrl = ParseHttpUrl(rawUrl);
      if (rawUrl.trim() && apiUrl === null) {
        req.session.flash = { type: "error", message: "آدرس API سپیدار نامعتبر است." };
        res.redirect("/developer/settings");
        return;
      }

      const apiKey = BodyString(req, "sepidarApiKey").trim();
      const password = BodyString(req, "sepidarApiPassword").trim();

      if (apiKey.length > 2048 || password.length > 2048) {
        req.session.flash = { type: "error", message: "توکن یا رمز سپیدار بیش از حد طولانی است." };
        res.redirect("/developer/settings");
        return;
      }

      if (!apiKey && !password && !rawUrl.trim()) {
        req.session.flash = { type: "ok", message: "تنظیمات سپیدار بدون تغییر ماند." };
        res.redirect("/developer/settings");
        return;
      }

      await SaveSepidarSettings({
        apiUrl: apiUrl || undefined,
        apiKey,
        password,
      });
      req.session.flash = { type: "ok", message: "اتصال سپیدار ذخیره شد." };
      res.redirect("/developer/settings");
    })
  );

  router.post(
    "/developer/settings/didar-sync",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      StartDidarSync("users");
      req.session.flash = {
        type: "ok",
        message: "همگام‌سازی کاربران دیدار شروع شد. پیشرفت را در صفحه کاربران ببینید.",
      };
      res.redirect("/developer/members");
    })
  );

  router.post(
    "/developer/settings/registration",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const enabled = BodyString(req, "enabled") === "1";
      await SetRegistrationEnabled(enabled);
      req.session.flash = {
        type: "ok",
        message: enabled
          ? "ثبت‌نام فعال شد و در صفحه ورود نمایش داده می‌شود."
          : "ثبت‌نام غیرفعال شد و از ساختار ورود حذف شده است.",
      };
      res.redirect("/developer/settings");
    })
  );

  router.post(
    "/developer/settings/debug-mode",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const enabled = BodyString(req, "enabled") === "1";
      await SetDebugModeEnabled(enabled);
      req.session.flash = {
        type: "ok",
        message: enabled
          ? "حالت Debug فعال شد — می‌توانید بخش‌های Live را جداگانه روشن کنید."
          : "حالت Debug غیرفعال شد — لاگ، polling و Live کاملاً خاموش است.",
      };
      res.redirect("/developer/settings");
    })
  );

  router.post(
    "/developer/settings/debug",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const section = BodyString(req, "section");
      if (!IsDebugSectionId(section)) {
        req.session.flash = { type: "error", message: "بخش Debug نامعتبر است." };
        res.redirect("/developer/settings");
        return;
      }

      const enabled = BodyString(req, "enabled") === "1";
      try {
        await SetDebugSection(section, enabled);
      } catch {
        req.session.flash = {
          type: "error",
          message: "ابتدا حالت Debug اصلی را از همین صفحه فعال کنید.",
        };
        res.redirect("/developer/settings");
        return;
      }

      const label = DEBUG_SECTIONS[section].label;
      req.session.flash = {
        type: "ok",
        message: enabled
          ? `حالت Live «${label}» فعال شد.`
          : `حالت Live «${label}» غیرفعال شد — فقط داده همگام‌سازی‌شده.`,
      };
      res.redirect("/developer/settings");
    })
  );

  return router;
}
