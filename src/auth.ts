import "server-only";
import bcrypt from "bcryptjs";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const credentialsSchema = z.object({
  email: z.email().transform((value) => value.trim().toLowerCase()),
  password: z.string().min(1),
});

// Its own cookie name, so sessions from sibling Gemz apps on localhost are never mistaken for these.
//
// The "__Secure-" prefix is only valid on an HTTPS site: a browser silently drops a prefixed cookie that is not marked
// Secure, so on http://localhost (for example `next start` on your own machine) sign-in "worked" for one page and then
// the next click went back to /login. The name and the Secure flag are therefore decided together, from APP_URL, never
// from NODE_ENV. Set APP_URL to the real https address in every deployed environment.
const useSecureCookies = (process.env.APP_URL ?? "").startsWith("https://");
const sessionCookieName = useSecureCookies ? "__Secure-gemz-invoicing.session-token" : "gemz-invoicing.session-token";

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  useSecureCookies,
  cookies: { sessionToken: { name: sessionCookieName } },
  pages: { signIn: "/login" },
  session: { strategy: "jwt" },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(rawCredentials) {
        const parsed = credentialsSchema.safeParse(rawCredentials);
        if (!parsed.success) return null;

        const user = await prisma.staffUser.findUnique({ where: { email: parsed.data.email } });
        if (!user?.isActive) return null;

        const matches = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!matches) return null;

        return { id: user.id, email: user.email, name: user.name, role: user.role, sessionVersion: user.sessionVersion };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.role = user.role;
        token.sessionVersion = user.sessionVersion;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.role = token.role === "ADMIN" || token.role === "FINANCE" ? token.role : "VIEWER";
        session.user.sessionVersion = typeof token.sessionVersion === "number" ? token.sessionVersion : -1;
      }
      return session;
    },
  },
});
