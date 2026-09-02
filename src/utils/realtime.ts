import type { IncomingMessage, Server as HttpServer } from "http";
import mongoose from "mongoose";
import { WebSocketServer, WebSocket } from "ws";
import { unsign as unsignCookie } from "cookie-signature";
import config from "../config";
import type { SessionUser } from "../types/user";
import { ListNotifications, RoleCanSee, UnreadNotificationCount, type PublicNotification } from "./notifications";
import { OnNotification } from "./notify-bus";
import { LiveMetricsHistory, StartLiveMetrics, type LiveMetricPoint } from "./live-metrics";

const COOKIE_NAME = "damoon.customer.sid";

interface SocketClient {
  ws: WebSocket;
  user: SessionUser;
}

const clients = new Set<SocketClient>();

function cookieValue(header: string | undefined, name: string): string {
  if (!header) {
    return "";
  }

  for (const part of header.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq < 0) {
      continue;
    }

    if (trimmed.slice(0, eq) === name) {
      try {
        return decodeURIComponent(trimmed.slice(eq + 1));
      } catch {
        return trimmed.slice(eq + 1);
      }
    }
  }

  return "";
}

function sessionIdFromCookie(header: string | undefined): string {
  const raw = cookieValue(header, COOKIE_NAME);
  if (!raw) {
    return "";
  }

  if (raw.startsWith("s:")) {
    const unsigned = unsignCookie(raw.slice(2), config.sessionSecret);
    return unsigned || "";
  }

  return raw;
}

async function userFromUpgrade(req: IncomingMessage): Promise<SessionUser | null> {
  const sid = sessionIdFromCookie(req.headers.cookie);
  if (!sid) {
    return null;
  }

  const sessions = mongoose.connection.db?.collection<{ _id: string; session?: unknown }>("sessions");
  const doc = await sessions?.findOne({ _id: sid });
  if (!doc) {
    return null;
  }

  const raw = (doc as { session?: unknown }).session;
  let data: { user?: SessionUser } | null = null;

  if (typeof raw === "string") {
    try {
      data = JSON.parse(raw) as { user?: SessionUser };
    } catch {
      return null;
    }
  } else if (raw && typeof raw === "object") {
    data = raw as { user?: SessionUser };
  }

  const user = data?.user;
  if (!user?.id || !user.role) {
    return null;
  }

  return user;
}

function send(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState !== WebSocket.OPEN) {
    return;
  }

  ws.send(JSON.stringify(payload));
}

export function PushNotification(notification: PublicNotification): void {
  for (const client of clients) {
    if (!RoleCanSee(client.user.role, notification.audience)) {
      continue;
    }

    void UnreadNotificationCount(client.user)
      .then((unreadCount) => {
        send(client.ws, {
          type: "notification",
          notification: { ...notification, read: false },
          unreadCount,
        });
      })
      .catch(() => undefined);
  }
}

export function OnlineUserCount(): number {
  const ids = new Set<string>();
  for (const client of clients) {
    if (client.ws.readyState === WebSocket.OPEN && client.user.id) {
      ids.add(client.user.id);
    }
  }
  return ids.size;
}

function publishLiveMetrics(payload: { type: "live-metrics"; point?: LiveMetricPoint; history?: LiveMetricPoint[] }): void {
  for (const client of clients) {
    if (client.user.role !== "developer") {
      continue;
    }
    send(client.ws, payload);
  }
}

export function AttachNotificationSocket(server: HttpServer): void {
  if (!config.websocketEnabled) {
    return;
  }

  OnNotification(PushNotification);
  StartLiveMetrics({
    onlineCount: OnlineUserCount,
    publish: publishLiveMetrics,
  });
  const wss = new WebSocketServer({ server, path: "/ws/notifications" });

  wss.on("connection", (ws, req) => {
    void (async () => {
      const user = await userFromUpgrade(req);
      if (!user) {
        ws.close(4401, "auth");
        return;
      }

      const client: SocketClient = { ws, user };
      clients.add(client);

      try {
        const [items, unreadCount] = await Promise.all([ListNotifications(user), UnreadNotificationCount(user)]);
        send(ws, { type: "hello", items, unreadCount });
        if (user.role === "developer") {
          send(ws, { type: "live-metrics", history: LiveMetricsHistory() });
        }
      } catch {
        send(ws, { type: "hello", items: [], unreadCount: 0 });
      }

      ws.on("close", () => {
        clients.delete(client);
      });

      ws.on("error", () => {
        clients.delete(client);
      });
    })();
  });
}
