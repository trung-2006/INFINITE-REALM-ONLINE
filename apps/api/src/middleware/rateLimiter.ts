import rateLimit from "express-rate-limit";
import { ENV } from "../config/env.js";

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: ENV.AUTH_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Too Many Requests",
    message: "Quá nhiều yêu cầu xác thực. Vui lòng thử lại sau ít phút.",
    timestamp: new Date().toISOString(),
  },
});

export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: ENV.API_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Too Many Requests",
    message: "Quá nhiều yêu cầu tới máy chủ. Vui lòng chậm lại.",
    timestamp: new Date().toISOString(),
  },
});
