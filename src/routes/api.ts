import { Router } from "express";
import config from "../config";
import { GetMongoStatus } from "../db/mongo";

const router = Router();

router.get("/health", (_req, res) => {
  const mongo = GetMongoStatus();

  res.status(mongo.connected ? 200 : 503).json({
    ok: mongo.connected,
    service: config.appNameEn,
    name: config.appName,
    time: new Date().toISOString(),
    mongo,
  });
});

router.get("/club", (_req, res) => {
  res.json({
    ok: true,
    club: {
      name: config.appName,
      nameEn: config.appNameEn,
    },
  });
});

export default router;
