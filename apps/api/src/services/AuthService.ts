import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { AccountStatus, prisma } from "@infinite-realm/database";
import type { AuthSessionResponse, AuthUserDTO } from "@infinite-realm/shared";
import { ENV } from "../config/env.js";
import { hashSessionToken } from "../middleware/authMiddleware.js";
import { AppError } from "../utils/errors.js";

function toAuthUserDTO(user: {
  id: string;
  email: string;
  username: string;
  createdAt: Date;
  account: { status: AccountStatus; lastLoginAt: Date | null } | null;
}): AuthUserDTO {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    status: user.account?.status ?? "ACTIVE",
    createdAt: user.createdAt.toISOString(),
    lastLoginAt: user.account?.lastLoginAt ? user.account.lastLoginAt.toISOString() : null,
  };
}

export class AuthService {
  public async register(input: {
    readonly email: string;
    readonly username: string;
    readonly password: string;
    readonly ipAddress?: string;
    readonly userAgent?: string;
  }): Promise<AuthSessionResponse> {
    const email = input.email.trim().toLowerCase();
    const username = input.username.trim();

    const existing = await prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: email, mode: "insensitive" } },
          { username: { equals: username, mode: "insensitive" } },
        ],
      },
      select: { email: true, username: true },
    });

    if (existing) {
      const conflictField =
        existing.email.toLowerCase() === email ? "Email" : "Tên tài khoản (username)";
      throw new AppError(409, "ACCOUNT_EXISTS", `${conflictField} đã được sử dụng.`);
    }

    const passwordHash = await bcrypt.hash(input.password, ENV.BCRYPT_ROUNDS);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ENV.JWT_EXPIRES_IN_SECONDS * 1000);

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          username,
          account: {
            create: {
              passwordHash,
              status: AccountStatus.ACTIVE,
              lastLoginAt: now,
            },
          },
        },
        include: { account: true },
      });

      const session = await tx.playerSession.create({
        data: {
          userId: user.id,
          tokenHash: `pending_${user.id}_${now.getTime()}`,
          expiresAt,
          ipAddress: input.ipAddress?.slice(0, 64),
          userAgent: input.userAgent?.slice(0, 255),
        },
      });

      const token = jwt.sign({ sub: user.id, sid: session.id }, ENV.JWT_SECRET, {
        expiresIn: ENV.JWT_EXPIRES_IN_SECONDS,
      });

      await tx.playerSession.update({
        where: { id: session.id },
        data: { tokenHash: hashSessionToken(token) },
      });

      return { user, token, expiresAt };
    });

    return {
      token: result.token,
      expiresAt: result.expiresAt.toISOString(),
      user: toAuthUserDTO(result.user),
    };
  }

  public async login(input: {
    readonly emailOrUsername: string;
    readonly password: string;
    readonly ipAddress?: string;
    readonly userAgent?: string;
  }): Promise<AuthSessionResponse> {
    const identifier = input.emailOrUsername.trim();

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: identifier.toLowerCase(), mode: "insensitive" } },
          { username: { equals: identifier, mode: "insensitive" } },
        ],
      },
      include: { account: true },
    });

    if (!user || !user.account) {
      throw new AppError(401, "INVALID_CREDENTIALS", "Email/tên đăng nhập hoặc mật khẩu không đúng.");
    }

    if (user.account.status !== AccountStatus.ACTIVE) {
      throw new AppError(403, "ACCOUNT_INACTIVE", "Tài khoản đang bị tạm khóa.");
    }

    const passwordMatches = await bcrypt.compare(input.password, user.account.passwordHash);
    if (!passwordMatches) {
      throw new AppError(401, "INVALID_CREDENTIALS", "Email/tên đăng nhập hoặc mật khẩu không đúng.");
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + ENV.JWT_EXPIRES_IN_SECONDS * 1000);

    const sessionResult = await prisma.$transaction(async (tx) => {
      await tx.account.update({
        where: { id: user.account!.id },
        data: { lastLoginAt: now },
      });

      const session = await tx.playerSession.create({
        data: {
          userId: user.id,
          tokenHash: `pending_${user.id}_${now.getTime()}`,
          expiresAt,
          ipAddress: input.ipAddress?.slice(0, 64),
          userAgent: input.userAgent?.slice(0, 255),
        },
      });

      const token = jwt.sign({ sub: user.id, sid: session.id }, ENV.JWT_SECRET, {
        expiresIn: ENV.JWT_EXPIRES_IN_SECONDS,
      });

      await tx.playerSession.update({
        where: { id: session.id },
        data: { tokenHash: hashSessionToken(token) },
      });

      return { token, expiresAt };
    });

    return {
      token: sessionResult.token,
      expiresAt: sessionResult.expiresAt.toISOString(),
      user: toAuthUserDTO({
        ...user,
        account: { ...user.account, lastLoginAt: now },
      }),
    };
  }

  public async logout(sessionId: string): Promise<void> {
    await prisma.playerSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  public async getMe(userId: string): Promise<AuthUserDTO> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { account: true },
    });
    if (!user || !user.account) {
      throw new AppError(404, "USER_NOT_FOUND", "Không tìm thấy thông tin tài khoản.");
    }
    return toAuthUserDTO(user);
  }
}
