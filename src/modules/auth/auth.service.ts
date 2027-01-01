import bcrypt from "bcrypt";
import { prisma } from "../../config/prisma.js";
import {
  sendPasswordResetOtpEmail,
  sendRegisterOtpEmail,
} from "../../services/mail.service.js";
import {
  clearOtp,
  consumeVerifiedToken,
  generateAndStoreOtp,
  verifyOtpAndIssueToken,
} from "../../services/otp.service.js";
import { generateToken } from "../../utils/jwt.js";
import {
  type AuthServiceResult,
  type EmailOtpInput,
  type LoginUserInput,
  type RegisterUserInput,
  type ResetPasswordInput,
  type VerifyOtpInput,
} from "./auth.types.js";

export const sendRegistrationOtp = async (
  payload: EmailOtpInput,
): Promise<AuthServiceResult> => {
  const email = payload.email.trim().toLowerCase();

  const existingUser = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true },
  });

  if (existingUser) {
    return {
      statusCode: 409,
      success: false,
      message: "An account with this email already exists.",
    };
  }

  const generated = await generateAndStoreOtp("register", email);
  if (!generated.ok || !generated.otp) {
    return {
      statusCode: 429,
      success: false,
      message: `Please wait ${generated.retryAfterSeconds ?? 60} seconds before requesting a new code.`,
      data: { retryAfterSeconds: generated.retryAfterSeconds ?? 60 },
    };
  }

  try {
    await sendRegisterOtpEmail(email, generated.otp);
  } catch (error) {
    await clearOtp("register", email);
    console.error("Send Register OTP Mail Error:", error);
    return {
      statusCode: 500,
      success: false,
      message: "Unable to send verification email right now. Please try again.",
    };
  }

  return {
    statusCode: 200,
    success: true,
    message: "Verification code sent to your email.",
    data: { expiresInSeconds: 600, retryAfterSeconds: 60 },
  };
};

export const verifyRegistrationOtp = async (
  payload: VerifyOtpInput,
): Promise<AuthServiceResult> => {
  const email = payload.email.trim().toLowerCase();
  const verification = await verifyOtpAndIssueToken(
    "register",
    email,
    payload.otp,
  );

  if (!verification.ok || !verification.token) {
    if (verification.reason === "expired") {
      return {
        statusCode: 400,
        success: false,
        message: "Verification code has expired. Please request a new one.",
      };
    }

    if (verification.reason === "too_many_attempts") {
      return {
        statusCode: 429,
        success: false,
        message: "Too many incorrect attempts. Please request a new code.",
      };
    }

    return {
      statusCode: 400,
      success: false,
      message: `Invalid code. ${verification.attemptsRemaining ?? 0} attempts remaining.`,
    };
  }

  return {
    statusCode: 200,
    success: true,
    message: "Email verified successfully.",
    data: { verificationToken: verification.token },
  };
};

export const registerUser = async (
  payload: RegisterUserInput,
): Promise<AuthServiceResult> => {
  const email = payload.email.trim().toLowerCase();
  const username = payload.username.trim().toLowerCase();

  // Check duplicates before consuming the single-use verification token
  const existingUser = await prisma.user.findFirst({
    where: {
      OR: [
        { email: { equals: email, mode: "insensitive" } },
        { username: { equals: username, mode: "insensitive" } },
      ],
    },
    select: { email: true, username: true },
  });

  if (existingUser) {
    const isEmailMatch = existingUser.email.toLowerCase() === email;
    return {
      statusCode: 409,
      success: false,
      message: isEmailMatch
        ? "An account with this email already exists."
        : "That username is already taken.",
    };
  }

  const isEmailVerified = await consumeVerifiedToken(
    "register",
    payload.verificationToken,
    email,
  );

  if (!isEmailVerified) {
    return {
      statusCode: 400,
      success: false,
      message:
        "Email verification expired or invalid. Please verify your email again.",
    };
  }

  const hashedPassword = await bcrypt.hash(payload.password, 10);

  const user = await prisma.user.create({
    data: {
      fullName: payload.fullName.trim(),
      username,
      email,
      password: hashedPassword,
    },
  });

  const token = generateToken(user.id, user.username, user.role);

  return {
    statusCode: 201,
    success: true,
    message: "Account created successfully.",
    data: {
      token,
      user: {
        id: user.id,
        fullName: user.fullName,
        username: user.username,
        email: user.email,
        role: user.role,
      },
    },
  };
};

export const loginUser = async (
  payload: LoginUserInput,
): Promise<AuthServiceResult> => {
  const identifier = payload.identifier.trim();

  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { email: { equals: identifier, mode: "insensitive" } },
        { username: { equals: identifier, mode: "insensitive" } },
      ],
    },
  });

  if (!user) {
    return {
      statusCode: 401,
      success: false,
      message: "Invalid email, username, or password.",
    };
  }

  if (!user.isActive) {
    return {
      statusCode: 403,
      success: false,
      message: "This account has been deactivated.",
    };
  }

  const isPasswordCorrect = await bcrypt.compare(
    payload.password,
    user.password,
  );

  if (!isPasswordCorrect) {
    return {
      statusCode: 401,
      success: false,
      message: "Invalid email, username, or password.",
    };
  }

  const token = generateToken(user.id, user.username, user.role);

  return {
    statusCode: 200,
    success: true,
    message: "Login successful.",
    data: {
      token,
      user: {
        id: user.id,
        fullName: user.fullName,
        username: user.username,
        email: user.email,
        role: user.role,
      },
    },
  };
};

export const sendPasswordResetOtp = async (
  payload: EmailOtpInput,
): Promise<AuthServiceResult> => {
  const email = payload.email.trim().toLowerCase();

  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true, isActive: true },
  });

  // Generic success response if email isn't registered to prevent account enumeration
  if (!user || !user.isActive) {
    return {
      statusCode: 200,
      success: true,
      message:
        "If an account exists with this email, a 6-digit reset code has been sent.",
      data: { expiresInSeconds: 600, retryAfterSeconds: 60 },
    };
  }

  const generated = await generateAndStoreOtp("reset", email);
  if (!generated.ok || !generated.otp) {
    return {
      statusCode: 429,
      success: false,
      message: `Please wait ${generated.retryAfterSeconds ?? 60} seconds before requesting another code.`,
      data: { retryAfterSeconds: generated.retryAfterSeconds ?? 60 },
    };
  }

  try {
    await sendPasswordResetOtpEmail(email, generated.otp);
  } catch (error) {
    await clearOtp("reset", email);
    console.error("Send Password Reset OTP Mail Error:", error);
    return {
      statusCode: 500,
      success: false,
      message: "Unable to send reset email right now. Please try again.",
    };
  }

  return {
    statusCode: 200,
    success: true,
    message:
      "If an account exists with this email, a 6-digit reset code has been sent.",
    data: { expiresInSeconds: 600, retryAfterSeconds: 60 },
  };
};

export const verifyPasswordResetOtp = async (
  payload: VerifyOtpInput,
): Promise<AuthServiceResult> => {
  const email = payload.email.trim().toLowerCase();
  const verification = await verifyOtpAndIssueToken("reset", email, payload.otp);

  if (!verification.ok || !verification.token) {
    if (verification.reason === "expired") {
      return {
        statusCode: 400,
        success: false,
        message: "Reset code has expired. Please request a new one.",
      };
    }

    if (verification.reason === "too_many_attempts") {
      return {
        statusCode: 429,
        success: false,
        message: "Too many incorrect attempts. Please request a new code.",
      };
    }

    return {
      statusCode: 400,
      success: false,
      message: `Invalid reset code. ${verification.attemptsRemaining ?? 0} attempts remaining.`,
    };
  }

  return {
    statusCode: 200,
    success: true,
    message: "Code verified. You can now set a new password.",
    data: { resetToken: verification.token },
  };
};

export const resetUserPassword = async (
  payload: ResetPasswordInput,
): Promise<AuthServiceResult> => {
  const email = payload.email.trim().toLowerCase();

  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true, isActive: true },
  });

  if (!user || !user.isActive) {
    return {
      statusCode: 400,
      success: false,
      message: "Reset session is invalid or expired. Please start over.",
    };
  }

  const isTokenValid = await consumeVerifiedToken(
    "reset",
    payload.resetToken,
    email,
  );

  if (!isTokenValid) {
    return {
      statusCode: 400,
      success: false,
      message: "Reset session is invalid or expired. Please request a new code.",
    };
  }

  const hashedPassword = await bcrypt.hash(payload.newPassword, 10);

  await prisma.user.update({
    where: { id: user.id },
    data: { password: hashedPassword },
  });

  return {
    statusCode: 200,
    success: true,
    message: "Password updated successfully. You can now sign in.",
  };
};

export const checkUsernameAvailability = async (
  username: string,
): Promise<AuthServiceResult> => {
  const existingUser = await prisma.user.findFirst({
    where: { username: { equals: username.trim(), mode: "insensitive" } },
    select: { id: true },
  });

  return {
    statusCode: 200,
    success: true,
    message: existingUser ? "Username already taken" : "Username available",
    data: { available: !existingUser },
  };
};

export const checkEmailAvailability = async (
  email: string,
): Promise<AuthServiceResult> => {
  const existingUser = await prisma.user.findFirst({
    where: { email: { equals: email.trim(), mode: "insensitive" } },
    select: { id: true },
  });

  return {
    statusCode: 200,
    success: true,
    message: existingUser ? "Email already registered" : "Email available",
    data: { available: !existingUser },
  };
};
