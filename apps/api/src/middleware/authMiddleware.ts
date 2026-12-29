import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "@infinite-realm/database";
import { ENV } from "../config/env.js";
import { AppError } from "../utils/errors.js";

export interface AuthenticatedContext {
  readonly userId: string;
  readonly sessionId: string;
  readonly email: string;
  readonly username: string;
  readonly tokenHash: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedContext;
    }
  }
}

interface JwtPayloadShape {
  readonly sub: string;
  readonly sid: string;
}

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new AppError(401, "UNAUTHORIZED", "Thiếu token xác thực (Authorization Bearer).");
    }

    const token = authHeader.slice("Bearer ".length).trim();
    if (!token) {
      throw new AppError(401, "UNAUTHORIZED", "Token xác thực không hợp lệ.");
    }

    let payload: JwtPayloadShape;
    try {
      const decoded = jwt.verify(token, ENV.JWT_SECRET);
      if (
        typeof decoded !== "object" ||
        decoded === null ||
        typeof (decoded as JwtPayloadShape).sub !== "string" ||
        typeof (decoded as JwtPayloadShape).sid !== "string"
      ) {
        throw new AppError(401, "UNAUTHORIZED", "Payload token không hợp lệ.");
      }
      payload = decoded as JwtPayloadShape;
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }
      throw new AppError(401, "UNAUTHORIZED", "Token đã hết hạn hoặc không hợp lệ.");
    }

    const tokenHash = hashSessionToken(token);
    const session = await prisma.playerSession.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: { account: true },
        },
      },
    });

    if (
      !session ||
      session.id !== payload.sid ||
      session.userId !== payload.sub ||
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= Date.now()
    ) {
      throw new AppError(401, "SESSION_INVALID", "Phiên đăng nhập đã hết hạn hoặc đã đăng xuất.");
    }

    if (!session.user.account || session.user.account.status !== "ACTIVE") {
      throw new AppError(403, "ACCOUNT_INACTIVE", "Tài khoản hiện không ở trạng thái hoạt động.");
    }

    req.auth = {
      userId: session.user.id,
      sessionId: session.id,
      email: session.user.email,
      username: session.user.username,
      tokenHash,
    };

    next();
  } catch (error) {
    next(error);
  }
}
