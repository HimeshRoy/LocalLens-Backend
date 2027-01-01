import "dotenv/config";
import mongoose from "mongoose";

let isConnecting = false;

export const connectChatDb = async (): Promise<void> => {
     const uri = process.env.CHAT_MONGO_URI?.trim();

     if (!uri) {
          console.warn("CHAT_MONGO_URI is not set — Chat DB connection skipped.");
          return;
     }

     if (mongoose.connection.readyState === 1 || isConnecting) {
          return;
     }

     try {
          isConnecting = true;
          await mongoose.connect(uri, {
               maxPoolSize: 20,
               minPoolSize: 2,
               serverSelectionTimeoutMS: 8000,
               socketTimeoutMS: 45000,
          });
          console.log("Chat MongoDB connected");
     } catch (error: any) {
          console.error("Chat MongoDB connection error:", error?.message ?? error);
     } finally {
          isConnecting = false;
     }
};

mongoose.connection.on("disconnected", () => {
     console.warn("Chat MongoDB disconnected");
});

mongoose.connection.on("error", (err) => {
     console.error("Chat MongoDB error:", err.message);
});

export const isChatDbReady = () => mongoose.connection.readyState === 1;
