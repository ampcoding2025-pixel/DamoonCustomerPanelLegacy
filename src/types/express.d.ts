import type { FlashMessage, SessionUser } from "./user";
import type { NavItem } from "../config/nav";

export type {};

declare global {
  namespace Express {
    interface Locals {
      currentUser: SessionUser | null;
      isDeveloper: boolean;
      flash: FlashMessage | null;
      navGroups: Array<{ id: string; label: string; items: NavItem[] }>;
      railItems: NavItem[];
      userInitials: string;
      page: string;
      registrationEnabled: boolean;
    }
  }
}

declare module "express-session" {
  interface SessionData {
    user?: SessionUser;
    flash?: FlashMessage;
    captcha?: {
      hash: string;
      expiresAt: number;
    };
    authFails?: number;
    authLockUntil?: number;
  }
}
