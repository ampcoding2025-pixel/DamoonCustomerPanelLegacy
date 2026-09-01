import https from "https";
import type { Server } from "http";
import createApp from "./app";
import config from "./config";
import { connectMongo, disconnectMongo } from "./db/mongo";
import { seedDeveloper, seedPanelSettings } from "./db/seed";
import { migrateDidarCollections } from "./db/migrate";
import { ensureMissingCustomerCredentials } from "./utils/customer-access";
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
import { Notification, NotificationRead } from "./models/notification";
import { BaleMessage } from "./models/bale-message";
import { BaleUser } from "./models/bale-user";
import { attachNotificationSocket } from "./utils/realtime";
import { startCacheMaintenance } from "./utils/cache";
import { listLanAddresses } from "./utils/network";
import { createDevTlsCredentials, devUrlScheme } from "./utils/dev-tls";
import { ensureBaleWebhookRegistered } from "./utils/bale";

function logListenUrls(): void {
  const scheme = devUrlScheme(config.devHttps);
  console.log(`${config.appName} | ${config.appNameEn}`);
  console.log(`Local:   ${scheme}://localhost:${config.port}`);

  if (config.devHttps && !config.isProduction) {
    console.log("Dev HTTPS enabled (self-signed). Use https://localhost — not http.");
  }

  if (config.lanAccess) {
    const addresses = listLanAddresses();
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
  await connectMongo();
  await migrateDidarCollections();
  await Promise.all([
    Member.syncIndexes(),
    PanelSettings.syncIndexes(),
    DidarUser.syncIndexes(),
    DidarCompany.syncIndexes(),
    DidarCustomer.syncIndexes(),
    DidarProduct.syncIndexes(),
    DidarLookup.syncIndexes(),
    DidarInvoice.syncIndexes(),
    DidarDeal.syncIndexes(),
    AppCache.syncIndexes(),
    PurchaseRequest.syncIndexes(),
    Notification.syncIndexes(),
    NotificationRead.syncIndexes(),
    BaleMessage.syncIndexes(),
    BaleUser.syncIndexes(),
  ]);
  await seedDeveloper();
  await seedPanelSettings();
  startCacheMaintenance();

  const app = createApp();
  const tls = config.devHttps ? await createDevTlsCredentials() : null;
  const server: Server = tls
    ? https.createServer(tls, app).listen(config.port, config.host, logListenUrls)
    : app.listen(config.port, config.host, logListenUrls);
  attachNotificationSocket(server);

  void ensureBaleWebhookRegistered(config.publicUrl)
    .then((url) => {
      if (url) {
        console.log(`Bale webhook: ${url}`);
      } else if (config.publicUrl) {
        console.log("Bale webhook registration skipped (bot token not configured).");
      } else {
        console.warn("Bale webhook: set PUBLIC_URL to receive Bale messages via webhook.");
      }
    })
    .catch((err) => {
      console.error("Bale webhook registration failed:", err);
    });

  void ensureMissingCustomerCredentials()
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
    await disconnectMongo();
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
