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
import { ExposeUser } from "./middleware/auth";
import { FormatDidarValue } from "./utils/didar-view";
import { ResolvePublicBaseUrl } from "./utils/network";
import { DevUrlScheme } from "./utils/dev-tls";
import NotFound from "./middleware/notFound";
import ErrorHandler from "./middleware/errorHandler";

export default function createApp(): Express {
  const app = express();
  const scheme = DevUrlScheme(config.devHttps);

  app.set("view engine", "ejs");
  app.set("views", path.join(__dirname, "views"));
  app.set("trust proxy", config.trustProxy);
  app.locals.appName = config.appName;
  app.locals.appNameEn = config.appNameEn;
  app.locals.FormatDidarValue = FormatDidarValue;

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
          connectSrc: ["'self'"],
        },
      },
    })
  );
  app.use(cors());
  app.use(morgan(config.nodeEnv === "production" ? "combined" : "dev"));
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use("/js", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use(express.static(path.join(__dirname, "..", "public")));
  app.use((req, res, next) => {
    res.locals.publicBaseUrl = ResolvePublicBaseUrl(req, config.publicUrl, config.port, scheme);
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
  app.use(ExposeUser);

  app.use(webhookRoutes);
  app.use("/", pageRoutes);
  app.use("/api", apiRoutes);

  app.use(NotFound);
  app.use(ErrorHandler);

  return app;
}
