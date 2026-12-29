import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/authMiddleware.js";
import { authRateLimiter } from "../middleware/rateLimiter.js";
import { AuthService } from "../services/AuthService.js";
import { AppError, asyncHandler } from "../utils/errors.js";

const registerSchema = z.object({
  email: z.string().trim().email("Email không hợp lệ.").max(255),
  username: z
    .string()
    .trim()
    .min(3, "Username phải có ít nhất 3 ký tự.")
    .max(32, "Username tối đa 32 ký tự.")
    .regex(/^[a-zA-Z0-9_]+$/, "Username chỉ được chứa chữ cái, chữ số và dấu gạch dưới."),
  password: z
    .string()
    .min(8, "Mật khẩu phải có ít nhất 8 ký tự.")
    .max(128, "Mật khẩu tối đa 128 ký tự."),
});

const loginSchema = z.object({
  emailOrUsername: z.string().trim().min(1, "Vui lòng nhập email hoặc tên đăng nhập.").max(255),
  password: z.string().min(1, "Vui lòng nhập mật khẩu.").max(128),
});

export function createAuthRouter(authService = new AuthService()): Router {
  const router = Router();

  router.post(
    "/register",
    authRateLimiter,
    asyncHandler(async (req, res) => {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message ?? "Dữ liệu đăng ký không hợp lệ.";
        throw new AppError(400, "VALIDATION_ERROR", msg);
      }

      const session = await authService.register({
        ...parsed.data,
        ipAddress: req.ip,
        userAgent: req.get("user-agent") ?? undefined,
      });

      res.status(201).json(session);
    }),
  );

  router.post(
    "/login",
    authRateLimiter,
    asyncHandler(async (req, res) => {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message ?? "Dữ liệu đăng nhập không hợp lệ.";
        throw new AppError(400, "VALIDATION_ERROR", msg);
      }

      const session = await authService.login({
        ...parsed.data,
        ipAddress: req.ip,
        userAgent: req.get("user-agent") ?? undefined,
      });

      res.status(200).json(session);
    }),
  );

  router.post(
    "/logout",
    requireAuth,
    asyncHandler(async (req, res) => {
      await authService.logout(req.auth!.sessionId);
      res.status(200).json({ status: "ok", message: "Đăng xuất thành công." });
    }),
  );

  router.get(
    "/me",
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = await authService.getMe(req.auth!.userId);
      res.status(200).json({ user });
    }),
  );

  return router;
}
