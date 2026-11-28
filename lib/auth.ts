if (process.env.NODE_ENV === "development") {
  // 在本地开发环境下，强制覆盖 NEXTAUTH_URL 为 localhost:3000，
  // 避免使用生产域名导致的 Cookie 域和安全传输（__Secure- 限制）失效，从而解决登录重定向死循环。
  process.env.NEXTAUTH_URL = "http://localhost:3000";
}

import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { db } from "./db";
import bcrypt from "bcryptjs";
import { createHash } from "crypto";
import { customAlphabet } from "nanoid";
import { checkRateLimit } from "./rate-limit";
import { ensureInviteCode, validateInviteCode } from "./coupon";
import {
  checkSmsVerifyCode,
  isAliyunSmsConfigured,
  isValidChinaPhone,
  normalizePhone,
} from "./aliyun-sms";

const SYSTEM_PROMO_CODES = ["MEAL2026", "WELCOME", "TIMELEFT", "FANFOU"];

function generateCouponCode(): string {
  const codeGen = customAlphabet("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", 4);
  return `COUP-${codeGen()}-${codeGen()}`;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(db),
  trustHost: true,
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  providers: [
    ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          }),
        ]
      : []),
    CredentialsProvider({
      id: "credentials",
      name: "邮箱登录",
      credentials: {
        email: { label: "邮箱", type: "email" },
        password: { label: "密码", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const emailClean = (credentials.email as string).toLowerCase().trim();

        // Rate limit: 5 login attempts per email per 15 minutes to prevent
        // password spraying (unlimited bcrypt.compare attempts otherwise).
        const loginLimit = await checkRateLimit(`login:email:${emailClean}`, {
          maxRequests: 5,
          windowMs: 15 * 60 * 1000,
        });
        if (!loginLimit.allowed) {
          return null;
        }

        const user = await db.user.findUnique({
          where: { email: emailClean },
        });

        if (!user || !user.passwordHash || user.isBanned || !user.isActive) {
          return null;
        }

        const isPasswordValid = await bcrypt.compare(
          credentials.password as string,
          user.passwordHash
        );

        if (!isPasswordValid) {
          return null;
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        };
      },
    }),
    CredentialsProvider({
      id: "magiclink",
      name: "Magic Link",
      credentials: {
        token: { type: "text" },
        email: { type: "email" },
      },
      async authorize(credentials) {
        if (!credentials?.token || !credentials?.email) {
          return null;
        }

        const emailClean = (credentials.email as string).toLowerCase().trim();
        const tokenHash = hashToken(credentials.token as string);

        // Atomic single-use token claim: prevents race conditions and unhandled P2025
        const deleted = await db.verificationToken.deleteMany({
          where: {
            token: tokenHash,
            identifier: emailClean,
            expires: { gt: new Date() },
          },
        });

        if (deleted.count !== 1) {
          return null;
        }

        const user = await db.user.findUnique({
          where: { email: emailClean },
        });

        if (!user || user.isBanned || !user.isActive) {
          return null;
        }

        if (!user.emailVerified) {
          await db.user.update({
            where: { id: user.id },
            data: { emailVerified: new Date() },
          }).catch(() => {});
        }

        return {
          id: user.id,
          email: user.email,
          phone: user.phone,
          name: user.name,
          role: user.role,
        };
      },
    }),
    CredentialsProvider({
      id: "sms",
      name: "手机号验证码登录",
      credentials: {
        phone: { label: "手机号", type: "text" },
        code: { label: "验证码", type: "text" },
        name: { label: "名字", type: "text" },
        inviteCode: { label: "邀请码", type: "text" },
      },
      async authorize(credentials) {
        const phone = normalizePhone(credentials?.phone);
        const code =
          typeof credentials?.code === "string" ? credentials.code.trim() : "";

        if (!isValidChinaPhone(phone) || !/^\d{4,8}$/.test(code)) {
          return null;
        }

        const verifyLimit = await checkRateLimit(`sms:verify:${phone}`, {
          maxRequests: 5,
          windowMs: 10 * 60 * 1000,
        });
        if (!verifyLimit.allowed) {
          return null;
        }

        if (isAliyunSmsConfigured()) {
          try {
            const checkResult = await checkSmsVerifyCode(phone, code);
            if (!checkResult.passed) {
              return null;
            }
          } catch (err) {
            console.error("[SMS] CheckSmsVerifyCode exception:", err);
            return null;
          }
        } else if (process.env.NODE_ENV === "development") {
          const deleted = await db.verificationToken.deleteMany({
            where: {
              identifier: `sms:${phone}`,
              token: hashToken(code),
              expires: { gt: new Date() },
            },
          });
          if (deleted.count !== 1) {
            return null;
          }
        } else {
          return null;
        }

        const existingUser = await db.user.findUnique({
          where: { phone },
        });

        if (existingUser) {
          if (existingUser.isBanned || !existingUser.isActive) {
            return null;
          }
          if (!existingUser.phoneVerified) {
            await db.user
              .update({
                where: { id: existingUser.id },
                data: { phoneVerified: new Date() },
              })
              .catch(() => {});
          }
          return {
            id: existingUser.id,
            email: existingUser.email,
            phone: existingUser.phone,
            name: existingUser.name,
            role: existingUser.role,
          };
        }

        // First-time phone verification: auto-create user and process invite code
        const rawName =
          typeof credentials?.name === "string" ? credentials.name.trim() : "";
        const displayName =
          rawName.length >= 2 && rawName.length <= 50
            ? rawName
            : `新朋友${phone.slice(-4)}`;

        const rawInviteCode =
          typeof credentials?.inviteCode === "string"
            ? credentials.inviteCode.trim().toUpperCase()
            : "";

        let inviteCodeRecord: { id: string; ownerId: string } | null = null;
        let isSystemPromoCode = false;
        let inviteCodeValid = false;

        if (rawInviteCode) {
          if (SYSTEM_PROMO_CODES.includes(rawInviteCode)) {
            inviteCodeValid = true;
            isSystemPromoCode = true;
          } else {
            const validation = await validateInviteCode(rawInviteCode);
            if (validation.valid && validation.invite) {
              inviteCodeValid = true;
              inviteCodeRecord = validation.invite;
            }
          }
        }

        const createdUser = await db.$transaction(async (tx) => {
          const newUser = await tx.user.create({
            data: {
              phone,
              phoneVerified: new Date(),
              name: displayName,
              role: "USER",
            },
          });

          if (inviteCodeValid) {
            try {
              const expiresAt = new Date();
              expiresAt.setDate(expiresAt.getDate() + 90);

              if (isSystemPromoCode) {
                await tx.freeCoupon.create({
                  data: {
                    code: generateCouponCode(),
                    userId: newUser.id,
                    welcomeText: `${displayName}，欢迎加入饭否！您已成功激活官方营销特权礼包【${rawInviteCode}】，在此为您送上一张全额免费活动组织餐券，开启您的同城盲盒社交聚餐吧。`,
                    expiresAt,
                    reason: "REGISTER",
                  },
                });
              } else if (inviteCodeRecord) {
                await tx.inviteCodeUsage.create({
                  data: {
                    inviteCodeId: inviteCodeRecord.id,
                    newUserId: newUser.id,
                  },
                });
                await tx.inviteCode.update({
                  where: { id: inviteCodeRecord.id },
                  data: { usageCount: { increment: 1 } },
                });
                await Promise.all([
                  tx.freeCoupon.create({
                    data: {
                      code: generateCouponCode(),
                      userId: newUser.id,
                      welcomeText: `${displayName}，欢迎加入！这张券是送给你的第一份礼物，用它免费参加一次心仪的活动吧。`,
                      expiresAt,
                      reason: "REGISTER",
                    },
                  }),
                  tx.freeCoupon.create({
                    data: {
                      code: generateCouponCode(),
                      userId: inviteCodeRecord.ownerId,
                      welcomeText: `你邀请的朋友${displayName}已注册成功！这张券是我们的感谢，期待你们在聚会中相遇。`,
                      expiresAt,
                      reason: "INVITED_SOMEONE",
                    },
                  }),
                ]);
              }
            } catch (err) {
              console.error("[SMS] Failed to process invite code:", err);
            }
          }

          return newUser;
        });

        try {
          await ensureInviteCode(createdUser.id);
        } catch (err) {
          console.error("[SMS] Failed to generate invite code:", err);
        }

        return {
          id: createdUser.id,
          email: createdUser.email,
          phone: createdUser.phone,
          name: createdUser.name,
          role: createdUser.role,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.phone = user.phone;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as string | undefined;
        session.user.phone = (token.phone as string | null | undefined) ?? null;
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  secret: process.env.NEXTAUTH_SECRET,
});
