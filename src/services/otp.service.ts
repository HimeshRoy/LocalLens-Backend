import crypto from "node:crypto";
import { redis } from "../config/redis.js";

export type OtpPurpose = "register" | "reset";

const OTP_TTL_SECONDS = 10 * 60; // 10 minutes
const COOLDOWN_TTL_SECONDS = 60; // 60 seconds between resends
const VERIFIED_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes to finish signup/reset
const MAX_ATTEMPTS = 5;

const normalizeEmail = (email: string) => email.trim().toLowerCase();

const hashValue = (value: string) =>
     crypto.createHash("sha256").update(value).digest("hex");

const otpKey = (purpose: OtpPurpose, email: string) =>
     `auth:otp:${purpose}:${normalizeEmail(email)}`;

const cooldownKey = (purpose: OtpPurpose, email: string) =>
     `auth:otp-cooldown:${purpose}:${normalizeEmail(email)}`;

const verifiedTokenKey = (purpose: OtpPurpose, token: string) =>
     `auth:verified:${purpose}:${hashValue(token)}`;

interface StoredOtpPayload {
     hash: string;
     attempts: number;
}

export const generateAndStoreOtp = async (
     purpose: OtpPurpose,
     email: string,
): Promise<{
     ok: boolean;
     otp?: string;
     retryAfterSeconds?: number;
}> => {
     const normalized = normalizeEmail(email);
     const cdKey = cooldownKey(purpose, normalized);

     const remainingCooldown = await redis.ttl(cdKey);
     if (remainingCooldown > 0) {
          return { ok: false, retryAfterSeconds: remainingCooldown };
     }

     // Cryptographically secure 6-digit OTP (100000 - 999999)
     const otp = crypto.randomInt(100000, 1000000).toString();

     const payload: StoredOtpPayload = {
          hash: hashValue(`${purpose}:${normalized}:${otp}`),
          attempts: 0,
     };

     await redis
          .multi()
          .set(otpKey(purpose, normalized), JSON.stringify(payload), "EX", OTP_TTL_SECONDS)
          .set(cdKey, "1", "EX", COOLDOWN_TTL_SECONDS)
          .exec();

     return { ok: true, otp };
};

export const verifyOtpAndIssueToken = async (
     purpose: OtpPurpose,
     email: string,
     otp: string,
): Promise<{
     ok: boolean;
     reason?: "expired" | "too_many_attempts" | "invalid";
     attemptsRemaining?: number;
     token?: string;
}> => {
     const normalized = normalizeEmail(email);
     const key = otpKey(purpose, normalized);

     const raw = await redis.get(key);
     if (!raw) {
          return { ok: false, reason: "expired" };
     }

     const stored = JSON.parse(raw) as StoredOtpPayload;
     if (stored.attempts >= MAX_ATTEMPTS) {
          await redis.del(key);
          return { ok: false, reason: "too_many_attempts" };
     }

     const expectedHash = Buffer.from(stored.hash, "hex");
     const candidateHash = Buffer.from(
          hashValue(`${purpose}:${normalized}:${otp.trim()}`),
          "hex",
     );

     const isMatch =
          expectedHash.length === candidateHash.length &&
          crypto.timingSafeEqual(expectedHash, candidateHash);

     if (!isMatch) {
          const nextAttempts = stored.attempts + 1;
          if (nextAttempts >= MAX_ATTEMPTS) {
               await redis.del(key);
               return { ok: false, reason: "too_many_attempts" };
          }

          const ttl = await redis.ttl(key);
          await redis.set(
               key,
               JSON.stringify({ hash: stored.hash, attempts: nextAttempts }),
               "EX",
               ttl > 0 ? ttl : OTP_TTL_SECONDS,
          );

          return {
               ok: false,
               reason: "invalid",
               attemptsRemaining: MAX_ATTEMPTS - nextAttempts,
          };
     }

     // Valid OTP -> consume it and issue a single-use verification token
     const token = crypto.randomBytes(32).toString("hex");
     await redis
          .multi()
          .del(key)
          .set(
               verifiedTokenKey(purpose, token),
               normalized,
               "EX",
               VERIFIED_TOKEN_TTL_SECONDS,
          )
          .exec();

     return { ok: true, token };
};

export const consumeVerifiedToken = async (
     purpose: OtpPurpose,
     token: string,
     expectedEmail: string,
): Promise<boolean> => {
     const key = verifiedTokenKey(purpose, token);
     const storedEmail = await redis.get(key);

     if (!storedEmail || storedEmail !== normalizeEmail(expectedEmail)) {
          return false;
     }

     await redis.del(key);
     return true;
};

export const clearOtp = async (purpose: OtpPurpose, email: string) => {
     const normalized = normalizeEmail(email);
     await redis.del(otpKey(purpose, normalized), cooldownKey(purpose, normalized));
};
