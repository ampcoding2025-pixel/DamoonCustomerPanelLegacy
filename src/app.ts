import express, { type Express } from "express";
import path from "path";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import session from "express-session";
import MongoStore from "connect-mongo";
import mongoose from "mongoose";

import config from "./config";
import pageRoutes from "./routes/pages";
import apiRoutes from "./routes/api";
import webhookRoutes from "./routes/webhooks";
import { exposeUser } from "./middleware/auth";
import { formatDidarValue } from "./utils/didar-view";
import { resolvePublicBaseUrl } from "./utils/network";
import { devUrlScheme } from "./utils/dev-tls";
import notFound from "./middleware/notFound";
import errorHandler from "./middleware/errorHandler";
import liveTraffic from "./middleware/liveTraffic";

export default function createApp(): Express {
  const app = express();
  const scheme = devUrlScheme(config.devHttps);

  app.set("view engine", "ejs");
  app.set("views", path.join(__dirname, "views"));
  app.set("trust proxy", config.trustProxy);
  app.locals.appName = config.appName;
  app.locals.appNameEn = config.appNameEn;
  app.locals.formatDidarValue = formatDidarValue;

  app.use(
    helmet({
      strictTransportSecurity: config.isProduction ? undefined : false,
      crossOriginOpenerPolicy: config.lanAccess && !config.isProduction ? false : undefined,
      crossOriginResourcePolicy: config.lanAccess && !config.isProduction ? false : undefined,
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          fontSrc: ["'self'"],
          imgSrc: ["'self'", "data:", "https://app.didar.me", "http://app.didar.me", "https://www.damoon-co.com", "https://damoon-co.com"],
          scriptSrc: ["'self'"],
          connectSrc: ["'self'", "ws:", "wss:"],
        },
      },
    })
  );
  app.use(cors());
  app.use(morgan(config.nodeEnv === "production" ? "combined" : "dev"));
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(express.static(path.join(__dirname, "..", "public")));
  app.use(liveTraffic);
  app.use((req, res, next) => {
    res.locals.publicBaseUrl = resolvePublicBaseUrl(req, config.publicUrl, config.port, scheme);
    next();
  });

  app.use(
    session({
      name: "damoon.customer.sid",
      secret: config.sessionSecret,
      resave: false,
      saveUninitialized: false,
      store: MongoStore.create({
        client: mongoose.connection.getClient(),
        collectionName: "sessions",
      }),
      cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: config.devHttps || config.isProduction,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      },
    })
  );
  app.use(exposeUser);

  app.use(webhookRoutes);
  app.use("/", pageRoutes);
  app.use("/api", apiRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
