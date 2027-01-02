import "dotenv/config";
import http from "node:http";

import app from "./app.js";
import { connectChatDb } from "./config/chat-db.js";
import { env } from "./config/env.js";
import { initSocket } from "./config/socket.js";

const httpServer = http.createServer(app);
initSocket(httpServer);

const port = Number(process.env.PORT || env.PORT || 5000);

const bootstrap = async () => {
  await connectChatDb();

  httpServer.listen(port, () => {
    console.log(`Server running on port ${port}`);
  });
};

const shutdown = (signal: string) => {
  console.log(`${signal} received, shutting down gracefully...`);
  httpServer.close(() => {
    process.exit(0);
  });
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

bootstrap().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
