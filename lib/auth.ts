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
import { checkRateLimit } from "./rate-limit";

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
          name: user.name,
          role: user.role,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as string | undefined;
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
