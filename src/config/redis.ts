import "dotenv/config";
import { Redis } from "ioredis";

const rawUrl = (process.env.REDIS_URL || "redis://127.0.0.1:6379")
     .trim()
     .replace(/^["']|["']$/g, "");

const needsTls =
     rawUrl.startsWith("rediss://") || rawUrl.includes(".upstash.io");

const redisUrl =
     needsTls && rawUrl.startsWith("redis://")
          ? rawUrl.replace(/^redis:\/\//, "rediss://")
          : rawUrl;

export const redis = new Redis(redisUrl, {
     maxRetriesPerRequest: 3,
     enableReadyCheck: true,
     keepAlive: 10000,
     ...(needsTls ? { tls: { rejectUnauthorized: false } } : {}),
});

redis.on("ready", () => {
     console.log("Redis ready");
});

redis.on("error", (err) => {
     console.error("Redis error:", err.message);
});
