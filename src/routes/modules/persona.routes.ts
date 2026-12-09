import { Router, type Request } from "express";
import asyncHandler from "../../middleware/asyncHandler";
import { IsDeveloper } from "../../models/member";
import { HomePathFor } from "../../config/nav";
import {
  DEMO_PERSONAS,
  IsSwitchableRole,
  ResolvePersonaSession,
  type SwitchableRole,
} from "../../utils/persona-switch";
import type { SessionUser } from "../../types/user";

function canUsePersonaSwitch(req: Request): boolean {
  if (!req.session?.user) {
    return false;
  }
  if (IsDeveloper(req.session.user)) {
    return true;
  }
  return Boolean(req.session.personaOrigin);
}

export function CreatePersonaRoutes(): Router {
  const router = Router();

  router.get(
    "/dev/as",
    asyncHandler(async (req, res) => {
      if (!canUsePersonaSwitch(req)) {
        res.status(403).render("error", {
          title: "عدم دسترسی",
          message: "سوییچ نقش فقط برای توسعه‌دهنده (یا پس از شروع سوییچ از حساب توسعه‌دهنده) فعال است.",
        });
        return;
      }

      const current = req.session.user?.role;
      const roles = (Object.keys(DEMO_PERSONAS) as SwitchableRole[]).map((key) => ({
        ...DEMO_PERSONAS[key],
        active: current === key,
        url: `http://localhost:${process.env.PORT || 3001}${DEMO_PERSONAS[key].path}`,
      }));

      res.type("html").send(`<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>سوییچ نقش | Damoon</title>
  <style>
    body { font-family: Tahoma, sans-serif; background: #eef3fb; color: #123274; margin: 0; padding: 2rem; }
    h1 { margin: 0 0 .5rem; }
    p { margin: 0 0 1.25rem; opacity: .8; }
    ul { list-style: none; padding: 0; margin: 0; display: grid; gap: .75rem; max-width: 28rem; }
    a { display: block; background: #fff; border-radius: 1rem; padding: 1rem 1.15rem; text-decoration: none; color: inherit; box-shadow: 0 8px 24px rgb(18 50 116 / .08); }
    a.active { outline: 2px solid #1a428f; background: #dfe9fb; }
    code { font-size: .85rem; opacity: .75; }
  </style>
</head>
<body>
  <h1>سوییچ پنل نقش‌ها</h1>
  <p>روی نقش بزنید یا URL را مستقیم باز کنید. نقش فعلی: <strong>${current || "—"}</strong></p>
  <ul>
    ${roles
      .map(
        (role) =>
          `<li><a class="${role.active ? "active" : ""}" href="${role.path}"><strong>${role.label}</strong><br/><code>${role.path}</code></a></li>`
      )
      .join("")}
  </ul>
</body>
</html>`);
    })
  );

  router.get(
    "/dev/as/:role",
    asyncHandler(async (req, res) => {
      if (!canUsePersonaSwitch(req)) {
        res.redirect("/login");
        return;
      }

      const roleParam = String(req.params.role || "").toLowerCase();
      if (!IsSwitchableRole(roleParam)) {
        res.status(404).render("error", {
          title: "یافت نشد",
          message: "نقش معتبر نیست. از /dev/as/developer|member|customer|expert استفاده کنید.",
        });
        return;
      }

      try {
        if (IsDeveloper(req.session.user) && !req.session.personaOrigin) {
          req.session.personaOrigin = { ...req.session.user } as SessionUser;
        }

        if (roleParam === "developer" && req.session.personaOrigin) {
          req.session.user = req.session.personaOrigin;
          delete req.session.personaOrigin;
        } else {
          req.session.user = await ResolvePersonaSession(roleParam);
          if (roleParam === "developer") {
            delete req.session.personaOrigin;
          }
        }

        const home = HomePathFor(req.session.user);
        req.session.save((err) => {
          if (err) {
            res.status(500).render("error", {
              title: "خطا",
              message: "ذخیره نشست برای سوییچ نقش انجام نشد.",
            });
            return;
          }
          res.redirect(home);
        });
      } catch (err) {
        res.status(400).render("error", {
          title: "سوییچ نقش",
          message: err instanceof Error ? err.message : "سوییچ نقش انجام نشد.",
        });
      }
    })
  );

  return router;
}
