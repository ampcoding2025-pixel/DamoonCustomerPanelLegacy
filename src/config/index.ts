import "dotenv/config";

function envFlag(name: string, defaultOn: boolean): boolean {
  const raw = process.env[name];
  if (raw == null || raw === "") {
    return defaultOn;
  }
  const value = raw.trim().toLowerCase();
  return value === "1" || value === "true" || value === "yes" || value === "on";
}

const lanAccess = envFlag("LAN_ACCESS", false);
const port = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";
const devHttps = envFlag("DEV_HTTPS", false);
const expertPanelEnabled = envFlag("EXPERT_PANEL_ENABLED", false);
const trustProxy = envFlag("TRUST_PROXY", true);

const config = {
  port,
  host: process.env.HOST?.trim() || "127.0.0.1",
  lanAccess,
  devHttps,
  expertPanelEnabled,
  trustProxy,
  publicUrl: process.env.PUBLIC_URL?.trim().replace(/\/$/, "") || "",
  didarDealAttachmentsField: process.env.DIDAR_DEAL_ATTACHMENTS_FIELD?.trim() || "",
  nodeEnv: process.env.NODE_ENV || "development",
  isProduction,
  appName: process.env.APP_NAME || "باشگاه مشتریان دامون",
  appNameEn: process.env.APP_NAME_EN || "Damoon Customer Club",
  mongodbUri: process.env.MONGODB_URI || "",
  sqlServer: {
    host: process.env.SQL_SERVER_HOST?.trim() || "",
    port: Number(process.env.SQL_SERVER_PORT) || 1433,
    database: process.env.SQL_SERVER_DATABASE?.trim() || "",
    user: process.env.SQL_SERVER_USER?.trim() || "",
    password: process.env.SQL_SERVER_PASSWORD ?? "",
    encrypt: envFlag("SQL_SERVER_ENCRYPT", true),
    trustServerCertificate: envFlag("SQL_SERVER_TRUST_SERVER_CERTIFICATE", true),
  },
  sessionSecret: process.env.SESSION_SECRET || "damoon-customer-dev-session",
  loginCaptchaEnabled: envFlag("LOGIN_CAPTCHA_ENABLED", true),
  /** Shared secret for Didar pre-invoice webhook (query `secret` or header `x-didar-webhook-secret`). */
  didarWebhookSecret: process.env.DIDAR_WEBHOOK_SECRET?.trim() || "",
  developer: {
    name: process.env.DEVELOPER_NAME?.trim() || "توسعه‌دهنده",
    username: process.env.DEVELOPER_USERNAME?.trim().toLowerCase() || process.env.DEVELOPER_EMAIL?.trim().toLowerCase() || "developer",
    email: process.env.DEVELOPER_EMAIL?.trim().toLowerCase() || "",
    password: process.env.DEVELOPER_PASSWORD || "",
  },
};

export default config;
