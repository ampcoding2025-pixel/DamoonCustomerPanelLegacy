import os from "os";
import type { Request } from "express";

export type LanAddress = {
  name: string;
  address: string;
};

function isIpv4(value: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(value);
}

export function listLanAddresses(): LanAddress[] {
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

export function primaryLanAddress(): string {
  return listLanAddresses()[0]?.address || "";
}

export function requestPublicScheme(req: Pick<Request, "protocol" | "get">): "http" | "https" {
  const forwarded = req.get("x-forwarded-proto");
  if (forwarded) {
    const proto = forwarded.split(",")[0]?.trim().toLowerCase();
    if (proto === "https" || proto === "http") {
      return proto;
    }
  }
  return req.protocol === "https" ? "https" : "http";
}

export function resolvePublicBaseUrl(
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
      return `${requestPublicScheme(req)}://${host}`;
    }
  }
  const lan = listLanAddresses()[0]?.address;
  if (lan) {
    return `${scheme}://${lan}:${port}`;
  }
  return `${scheme}://localhost:${port}`;
}
