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
import { AppCache } from "./models/app-cache";
import { PurchaseRequest } from "./models/purchase-request";
import { Notification, NotificationRead } from "./models/notification";
import { attachNotificationSocket } from "./utils/realtime";
import { startCacheMaintenance } from "./utils/cache";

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
    AppCache.syncIndexes(),
    PurchaseRequest.syncIndexes(),
    Notification.syncIndexes(),
    NotificationRead.syncIndexes(),
  ]);
  await seedDeveloper();
  await seedPanelSettings();
  startCacheMaintenance();

  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`${config.appName} | ${config.appNameEn}`);
    console.log(`Server running at http://localhost:${config.port}`);
  });
  attachNotificationSocket(server);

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
