import type { NextFunction, Request, Response } from "express";
import { isDeveloper } from "../models/member";
import { initials, navGroupsFor, railItemsFor, homePathFor } from "../config/nav";
import { getPublicSettings } from "../utils/settings";
import { CUSTOMER_ROLE } from "../types/user";
import { customerHasPanelAccess } from "../utils/customer-access";

const PUBLIC_AUTH_PATHS = new Set(["/login", "/register", "/captcha", "/logout"]);

function wantsJson(req: Request): boolean {
  return String(req.headers.accept || "").includes("application/json") || req.path.startsWith("/api/");
}

function dropCustomerSession(req: Request): void {
  delete req.session.user;
}

export async function exposeUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  const sessionUser = req.session.user;

  if (sessionUser?.role === CUSTOMER_ROLE) {
    const allowed = await customerHasPanelAccess(sessionUser.id);
    if (!allowed) {
      dropCustomerSession(req);

      if (!PUBLIC_AUTH_PATHS.has(req.path)) {
        req.session.flash = {
          type: "error",
          message: "دسترسی شما به پنل غیرفعال شده است.",
        };

        req.session.save((err) => {
          if (err) {
            next(err);
            return;
          }

          if (wantsJson(req)) {
            res.status(401).json({ ok: false, message: "دسترسی شما به پنل غیرفعال شده است." });
            return;
          }

          res.redirect("/login");
        });
        return;
      }
    }
  }

  const flash = req.session.flash || null;
  delete req.session.flash;

  res.locals.currentUser = req.session.user || null;
  res.locals.isDeveloper = isDeveloper(req.session.user);
  res.locals.flash = flash;
  res.locals.navGroups = req.session.user ? navGroupsFor(req.session.user) : [];
  res.locals.railItems = req.session.user ? railItemsFor(req.session.user) : [];
  res.locals.homePath = homePathFor(req.session.user);
  res.locals.userInitials = req.session.user ? initials(req.session.user.fullName) : "";
  res.locals.page = res.locals.page || "";
  res.locals.registrationEnabled = true;

  try {
    const settings = await getPublicSettings();
    res.locals.registrationEnabled = settings.registrationEnabled;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.session.user) {
    res.redirect("/login");
    return;
  }

  next();
}

export function requireDeveloper(req: Request, res: Response, next: NextFunction): void {
  if (!req.session.user) {
    res.redirect("/login");
    return;
  }

  if (!isDeveloper(req.session.user)) {
    res.status(403).render("error", {
      title: "دسترسی غیرمجاز",
      message: "فقط حساب توسعه‌دهنده به این بخش دسترسی دارد.",
    });
    return;
  }

  next();
}

export function requireCustomer(req: Request, res: Response, next: NextFunction): void {
  if (!req.session.user) {
    if (wantsJson(req)) {
      res.status(401).json({ ok: false, message: "وارد حساب شوید." });
      return;
    }
    res.redirect("/login");
    return;
  }

  if (req.session.user.role !== CUSTOMER_ROLE) {
    if (wantsJson(req)) {
      res.status(403).json({ ok: false, message: "این بخش فقط برای مشتریان باشگاه است." });
      return;
    }
    res.status(403).render("error", {
      title: "دسترسی غیرمجاز",
      message: "این بخش فقط برای مشتریان باشگاه است.",
    });
    return;
  }

  next();
}

export function redirectIfAuthenticated(req: Request, res: Response, next: NextFunction): void {
  if (!req.session.user) {
    next();
    return;
  }

  res.redirect(homePathFor(req.session.user));
}
