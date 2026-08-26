import "dotenv/config";

const config = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || "development",
  appName: process.env.APP_NAME || "باشگاه مشتریان دامون",
  appNameEn: process.env.APP_NAME_EN || "Damoon Customer Club",
  mongodbUri: process.env.MONGODB_URI || "",
  sessionSecret: process.env.SESSION_SECRET || "damoon-customer-dev-session",
  developer: {
    name: process.env.DEVELOPER_NAME?.trim() || "توسعه‌دهنده",
    username: process.env.DEVELOPER_USERNAME?.trim().toLowerCase() || "developer",
    email: process.env.DEVELOPER_EMAIL?.trim().toLowerCase() || "",
    password: process.env.DEVELOPER_PASSWORD || "",
  },
};

export default config;
