import os from "os";
import type { Request } from "express";

export type LanAddress = {
  name: string;
  address: string;
};

function isIpv4(value: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(value);
}

/** Lists non-internal IPv4 addresses from local network interfaces. */
export function ListLanAddresses(): LanAddress[] {
  const out: LanAddress[] = [];
  const nets = os.networkInterfaces();

  for (const [name, entries] of Object.entries(nets)) {
    if (!entries) {
      continue;
    }
    for (const net of entries) {
      const family = String(net.family);
      if (net.internal || (family !== "IPv4" && family !== "4") || !isIpv4(net.address)) {
        continue;
      }
      out.push({ name, address: net.address });
    }
  }

  return out;
}

/** Returns the first LAN address, or empty string when none exist. */
export function PrimaryLanAddress(): string {
  return ListLanAddresses()[0]?.address || "";
}

/** Derives the public scheme from X-Forwarded-Proto or the request protocol. */
export function RequestPublicScheme(req: Pick<Request, "protocol" | "get">): "http" | "https" {
  const forwarded = req.get("x-forwarded-proto");
  if (forwarded) {
    const proto = forwarded.split(",")[0]?.trim().toLowerCase();
    if (proto === "https" || proto === "http") {
      return proto;
    }
  }
  return req.protocol === "https" ? "https" : "http";
}

/** Builds the externally reachable base URL from config, request, or LAN fallback. */
export function ResolvePublicBaseUrl(
  req: Pick<Request, "protocol" | "get"> | undefined,
  publicUrl: string,
  port: number,
  scheme: "http" | "https" = "http"
): string {
  const trimmed = publicUrl.trim().replace(/\/$/, "");
  if (trimmed) {
    return trimmed;
  }
  if (req) {
    const host = req.get("host");
    if (host) {
      return `${RequestPublicScheme(req)}://${host}`;
    }
  }
  const lan = ListLanAddresses()[0]?.address;
  if (lan) {
    return `${scheme}://${lan}:${port}`;
  }
  return `${scheme}://localhost:${port}`;
}
