import "dotenv/config";
import http from "node:http";

import app from "./app.js";
import { connectChatDb } from "./config/chat-db.js";
import { env } from "./config/env.js";
import { initSocket } from "./config/socket.js";

const httpServer = http.createServer(app);
initSocket(httpServer);

const bootstrap = async () => {
  await connectChatDb();

  httpServer.listen(Number(env.PORT), () => {
    console.log(`Server running on http://localhost:${env.PORT}`);
  });
};

bootstrap();
