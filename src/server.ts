import https from "https";
import tls from "tls";
import type { Server } from "http";

// Trust the OS certificate store too: TLS-inspecting antivirus/proxies (e.g. Kaspersky) re-sign app.didar.me
// with a root that only Windows trusts, and Node's bundled CA list rejects it (SELF_SIGNED_CERT_IN_CHAIN).
// shortcut: needs Node >= 22.19 / 24.5 for setDefaultCACertificates; older Node must run with --use-system-ca.
if (typeof tls.setDefaultCACertificates === "function") {
  tls.setDefaultCACertificates([...new Set([...tls.getCACertificates("default"), ...tls.getCACertificates("system")])]);
}
import createApp from "./app";
import config from "./config";
import { ConnectMongo, DisconnectMongo } from "./db/mongo";
import { SeedBranchAdmin, SeedDeveloper, SeedPanelSettings } from "./db/seed";
import { SeedDemoPersonas } from "./utils/persona-switch";
import { MigrateDidarCollections } from "./db/migrate";
import { EnsureMissingCustomerCredentials } from "./utils/customer-access";
import { Member } from "./models/member";
import { PanelSettings } from "./models/settings";
import { DidarUser } from "./models/didar-user";
import { DidarCompany } from "./models/didar-company";
import { DidarCustomer } from "./models/didar-customer";
import { DidarProduct } from "./models/didar-product";
import { DidarLookup } from "./models/didar-lookup";
import { DidarInvoice } from "./models/didar-invoice";
import { DidarDeal } from "./models/didar-deal";
import { AppCache } from "./models/app-cache";
import { PurchaseRequest } from "./models/purchase-request";
import { CustomerPayment } from "./models/customer-payment";
import { BaleMessage } from "./models/bale-message";
import { BaleUser } from "./models/bale-user";
import { WebhookLog } from "./models/webhook-log";
import { SmsLog } from "./models/sms-log";
import { StartCacheMaintenance } from "./utils/cache";
import { GetPublicSettings } from "./utils/settings";
import { ListLanAddresses } from "./utils/network";
import { CreateDevTlsCredentials, DevUrlScheme } from "./utils/dev-tls";

function logListenUrls(): void {
  const scheme = DevUrlScheme(config.devHttps);
  console.log(`${config.appName} | ${config.appNameEn}`);
  console.log(`Local:   ${scheme}://localhost:${config.port}`);

  if (config.devHttps && !config.isProduction) {
    console.log("Dev HTTPS enabled (self-signed). Use https://localhost — not http.");
  }

  if (config.lanAccess) {
    const addresses = ListLanAddresses();
    if (addresses.length) {
      console.log("Network:");
      for (const item of addresses) {
        console.log(`  ${scheme}://${item.address}:${config.port}  (${item.name})`);
      }
    }
    if (!config.publicUrl && addresses[0]) {
      console.log(`Tip: PUBLIC_URL=${scheme}://${addresses[0].address}:${config.port}`);
    }
  }
}

async function startServer(): Promise<void> {
  await ConnectMongo();
  await MigrateDidarCollections();
  // Some Mongo-compatible backends (e.g. FerretDB) can throw IndexNotFound during syncIndexes clean-up.
  const syncIndex = async (label: string, work: Promise<unknown>): Promise<void> => {
    try {
      await work;
    } catch (err) {
      console.warn(`syncIndexes skipped for ${label}:`, err instanceof Error ? err.message : err);
    }
  };
  await Promise.all([
    syncIndex("Member", Member.syncIndexes()),
    syncIndex("PanelSettings", PanelSettings.syncIndexes()),
    syncIndex("DidarUser", DidarUser.syncIndexes()),
    syncIndex("DidarCompany", DidarCompany.syncIndexes()),
    syncIndex("DidarCustomer", DidarCustomer.syncIndexes()),
    syncIndex("DidarProduct", DidarProduct.syncIndexes()),
    syncIndex("DidarLookup", DidarLookup.syncIndexes()),
    syncIndex("DidarInvoice", DidarInvoice.syncIndexes()),
    syncIndex("DidarDeal", DidarDeal.syncIndexes()),
    syncIndex("AppCache", AppCache.syncIndexes()),
    syncIndex("PurchaseRequest", PurchaseRequest.syncIndexes()),
    syncIndex("CustomerPayment", CustomerPayment.syncIndexes()),
    syncIndex("BaleMessage", BaleMessage.syncIndexes()),
    syncIndex("BaleUser", BaleUser.syncIndexes()),
    syncIndex("WebhookLog", WebhookLog.syncIndexes()),
    syncIndex("SmsLog", SmsLog.syncIndexes()),
  ]);
  await SeedDeveloper();
  await SeedBranchAdmin();
  await SeedDemoPersonas();
  await SeedPanelSettings();
  await GetPublicSettings();
  StartCacheMaintenance();

  const app = createApp();
  const tls = config.devHttps ? await CreateDevTlsCredentials() : null;
  const server: Server = tls
    ? https.createServer(tls, app).listen(config.port, config.host, logListenUrls)
    : app.listen(config.port, config.host, logListenUrls);

  void EnsureMissingCustomerCredentials()
    .then((count) => {
      if (count > 0) {
        console.log(`Customer panel credentials created for ${count} customers.`);
      }
    })
    .catch((err) => {
      console.error("Customer credential backfill failed:", err);
    });

  async function shutdown(signal: string): Promise<void> {
    console.log(`${signal} received, shutting down...`);
    server.close();
    await DisconnectMongo();
    process.exit(0);
  }

  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });
  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
