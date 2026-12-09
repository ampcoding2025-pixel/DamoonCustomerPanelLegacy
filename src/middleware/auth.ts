import type { NextFunction, Request, Response } from "express";
import { IsDeveloper } from "../models/member";
import { Initials, NavGroupsFor, RailItemsFor, HomePathFor } from "../config/nav";
import config from "../config";
import { GetPublicSettings, GetBaleBotToken } from "../utils/settings";
import { EmptyDebugSectionFlags } from "../types/debug";
import { CUSTOMER_ROLE, EXPERT_ROLE } from "../types/user";
import { CustomerHasPanelAccess } from "../utils/customer-access";
import { ExpertHasPanelAccess } from "../utils/expert-access";
import { LookupJoinedAt, MemberSinceLabel } from "../utils/member-since";
import { LoadProductCatalog } from "../utils/product-catalog";

const PUBLIC_AUTH_PATHS = new Set(["/login", "/register", "/captcha", "/logout"]);

function wantsJson(req: Request): boolean {
  return String(req.headers.accept || "").includes("application/json") || req.path.startsWith("/api/");
}

function dropSessionUser(req: Request): void {
  delete req.session.user;
}

function rejectDisabledExpert(req: Request, res: Response, next: NextFunction): boolean {
  dropSessionUser(req);

  if (!PUBLIC_AUTH_PATHS.has(req.path)) {
    req.session.flash = {
      type: "error",
      message: "پنل کارشناسان در حال حاضر در دسترس نیست.",
    };

    req.session.save((err) => {
      if (err) {
        next(err);
        return;
      }

      if (wantsJson(req)) {
        res.status(403).json({ ok: false, message: "پنل کارشناسان در حال حاضر در دسترس نیست." });
        return;
      }

      res.redirect("/login");
    });
    return true;
  }

  return false;
}

/** Populates res.locals with user, nav, and public settings on every request. */
export async function ExposeUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  const sessionUser = req.session.user;

  // Revoke session when a disabled customer hits a protected route.
  if (sessionUser?.role === CUSTOMER_ROLE) {
    const allowed = await CustomerHasPanelAccess(sessionUser.id);
    if (!allowed) {
      dropSessionUser(req);

      if (!PUBLIC_AUTH_PATHS.has(req.path)) {
        req.session.flash = {
          type: "error",
          message: "دسترسی شما به پنل غیرفعال شده است. لطفاً با پشتیبانی دامون تماس بگیرید.",
        };

        req.session.save((err) => {
          if (err) {
            next(err);
            return;
          }

          if (wantsJson(req)) {
            res.status(401).json({ ok: false, message: "دسترسی شما به پنل غیرفعال شده است. لطفاً با پشتیبانی دامون تماس بگیرید." });
            return;
          }

          res.redirect("/login");
        });
        return;
      }
    }
  }

  if (sessionUser?.role === EXPERT_ROLE && !config.expertPanelEnabled) {
    if (rejectDisabledExpert(req, res, next)) {
      return;
    }
  }

  if (sessionUser?.role === EXPERT_ROLE) {
    const allowed = await ExpertHasPanelAccess(sessionUser.id);
    if (!allowed) {
      dropSessionUser(req);

      if (!PUBLIC_AUTH_PATHS.has(req.path)) {
        req.session.flash = {
          type: "error",
          message: "دسترسی شما به پنل کارشناس غیرفعال شده است.",
        };

        req.session.save((err) => {
          if (err) {
            next(err);
            return;
          }

          if (wantsJson(req)) {
            res.status(401).json({ ok: false, message: "دسترسی شما به پنل کارشناس غیرفعال شده است." });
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

  if (sessionUser && sessionUser.joinedAt === undefined) {
    try {
      sessionUser.joinedAt = await LookupJoinedAt(sessionUser);
      req.session.user = sessionUser;
    } catch {
      sessionUser.joinedAt = null;
    }
  }

  res.locals.currentUser = req.session.user || null;
  res.locals.isDeveloper = IsDeveloper(req.session.user);
  res.locals.canSwitchPersona = Boolean(IsDeveloper(req.session.user) || req.session.personaOrigin);
  res.locals.flash = flash;
  res.locals.homePath = HomePathFor(req.session.user);
  res.locals.userInitials = req.session.user ? Initials(req.session.user.fullName) : "";
  res.locals.memberSinceLabel = MemberSinceLabel(req.session.user?.joinedAt);
  res.locals.catalogCategories = [];
  res.locals.page = res.locals.page || "";
  res.locals.registrationEnabled = true;
  res.locals.expertPanelEnabled = config.expertPanelEnabled;
  res.locals.debugModeEnabled = false;
  res.locals.debugSections = EmptyDebugSectionFlags();

  try {
    // Catalog tree is only needed for customer nav (panel-start catalog submenu).
    // Loading Excel catalog on every authed request (developer/member/expert) was a hot-path cost.
    const needsCatalogNav = req.session.user?.role === CUSTOMER_ROLE;
    const [settings, baleToken, catalogCategories] = await Promise.all([
      GetPublicSettings(),
      GetBaleBotToken(),
      needsCatalogNav ? LoadProductCatalog() : Promise.resolve([]),
    ]);
    res.locals.catalogCategories = catalogCategories;
    const baleMessengerEnabled = Boolean(baleToken);
    const navOptions = { baleMessengerEnabled };

    res.locals.registrationEnabled = settings.registrationEnabled;
    res.locals.debugModeEnabled = settings.debugModeEnabled;
    res.locals.debugSections = settings.debugSections;
    res.locals.baleMessengerEnabled = baleMessengerEnabled;
    res.locals.navGroups = req.session.user ? NavGroupsFor(req.session.user, navOptions) : [];
    res.locals.railItems = req.session.user ? RailItemsFor(req.session.user, navOptions) : [];
    next();
  } catch (err) {
    next(err);
  }
}

/** Redirects unauthenticated users to the login page. */
export function RequireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.session.user) {
    res.redirect("/login");
    return;
  }

  next();
}

/** Restricts access to developer accounts only. */
export function RequireDeveloper(req: Request, res: Response, next: NextFunction): void {
  if (!req.session.user) {
    res.redirect("/login");
    return;
  }

  if (!IsDeveloper(req.session.user)) {
    res.status(403).render("error", {
      title: "عدم دسترسی",
      message: "فقط حساب توسعه‌دهنده به این بخش دسترسی دارد.",
    });
    return;
  }

  next();
}

/** Restricts access to customer-role accounts. */
export function RequireCustomer(req: Request, res: Response, next: NextFunction): void {
  if (!req.session.user) {
    if (wantsJson(req)) {
      res.status(401).json({ ok: false, message: "لطفاً وارد حساب کاربری خود شوید." });
      return;
    }
    res.redirect("/login");
    return;
  }

  if (req.session.user.role !== CUSTOMER_ROLE) {
    if (wantsJson(req)) {
      res.status(403).json({ ok: false, message: "این بخش ویژه مشتریان باشگاه است." });
      return;
    }
    res.status(403).render("error", {
      title: "عدم دسترسی",
      message: "این بخش ویژه مشتریان باشگاه است.",
    });
    return;
  }

  next();
}

/** Restricts access to expert-role accounts when the expert panel is enabled. */
export function RequireExpert(req: Request, res: Response, next: NextFunction): void {
  if (!config.expertPanelEnabled) {
    if (wantsJson(req)) {
      res.status(403).json({ ok: false, message: "پنل کارشناسان در حال حاضر در دسترس نیست." });
      return;
    }
    res.status(403).render("error", {
      title: "غیرفعال",
      message: "پنل کارشناسان در حال حاضر در دسترس نیست.",
    });
    return;
  }

  if (!req.session.user) {
    if (wantsJson(req)) {
      res.status(401).json({ ok: false, message: "لطفاً وارد حساب کاربری خود شوید." });
      return;
    }
    res.redirect("/login");
    return;
  }

  if (req.session.user.role !== EXPERT_ROLE) {
    if (wantsJson(req)) {
      res.status(403).json({ ok: false, message: "این بخش ویژه کارشناسان است." });
      return;
    }
    res.status(403).render("error", {
      title: "عدم دسترسی",
      message: "این بخش ویژه کارشناسان است.",
    });
    return;
  }

  next();
}

/** Allows developer or enabled expert accounts (staff-only routes). */
export function RequireStaff(req: Request, res: Response, next: NextFunction): void {
  if (!req.session.user) {
    if (wantsJson(req)) {
      res.status(401).json({ ok: false, message: "لطفاً وارد حساب کاربری خود شوید." });
      return;
    }
    res.redirect("/login");
    return;
  }

  if (IsDeveloper(req.session.user)) {
    next();
    return;
  }

  if (req.session.user.role === EXPERT_ROLE && config.expertPanelEnabled) {
    next();
    return;
  }

  if (req.session.user.role === EXPERT_ROLE && !config.expertPanelEnabled) {
    if (wantsJson(req)) {
      res.status(403).json({ ok: false, message: "پنل کارشناسان در حال حاضر در دسترس نیست." });
      return;
    }
    res.status(403).render("error", {
      title: "غیرفعال",
      message: "پنل کارشناسان در حال حاضر در دسترس نیست.",
    });
    return;
  }

  if (wantsJson(req)) {
    res.status(403).json({ ok: false, message: "این بخش ویژه کارشناسان و توسعه‌دهندگان است." });
    return;
  }
  res.status(403).render("error", {
    title: "عدم دسترسی",
    message: "این بخش ویژه کارشناسان و توسعه‌دهندگان است.",
  });
}

/** Sends authenticated users away from login/register pages to their home. */
export function RedirectIfAuthenticated(req: Request, res: Response, next: NextFunction): void {
  if (!req.session.user) {
    next();
    return;
  }

  res.redirect(HomePathFor(req.session.user));
}
