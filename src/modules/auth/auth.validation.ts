import { z } from "zod";

const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .email("Please enter a valid email address");

const otpField = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Please enter a valid 6-digit verification code");

const strongPasswordField = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(64, "Password cannot exceed 64 characters")
  .regex(/[A-Z]/, "Password must include at least one uppercase letter")
  .regex(/[a-z]/, "Password must include at least one lowercase letter")
  .regex(/[0-9]/, "Password must include at least one number")
  .regex(/[^A-Za-z0-9]/, "Password must include at least one special character");

export const sendRegisterOtpSchema = z.object({
  body: z.object({
    email: emailField,
  }),
});

export const verifyRegisterOtpSchema = z.object({
  body: z.object({
    email: emailField,
    otp: otpField,
  }),
});

export const registerSchema = z.object({
  body: z.object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(100, "Full name cannot exceed 100 characters"),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .min(3, "Username must be at least 3 characters")
      .max(30, "Username cannot exceed 30 characters")
      .regex(
        /^[a-z0-9._]+$/,
        "Username can only contain letters, numbers, dots, and underscores",
      ),
    email: emailField,
    password: strongPasswordField,
    verificationToken: z
      .string()
      .trim()
      .min(16, "Email verification token is required"),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    identifier: z.string().trim().min(1, "Email or username is required"),
    password: z.string().min(1, "Password is required"),
  }),
});

export const forgotPasswordSchema = z.object({
  body: z.object({
    email: emailField,
  }),
});

export const verifyResetOtpSchema = z.object({
  body: z.object({
    email: emailField,
    otp: otpField,
  }),
});

export const resetPasswordSchema = z.object({
  body: z.object({
    email: emailField,
    resetToken: z.string().trim().min(16, "Reset token is required"),
    newPassword: strongPasswordField,
  }),
});

export const checkUsernameSchema = z.object({
  query: z.object({
    username: z
      .string()
      .trim()
      .toLowerCase()
      .min(3, "Username must be at least 3 characters")
      .max(30, "Username cannot exceed 30 characters")
      .regex(
        /^[a-z0-9._]+$/,
        "Username can only contain letters, numbers, dots, and underscores",
      ),
  }),
});

export const checkEmailSchema = z.object({
  query: z.object({
    email: emailField,
  }),
});
