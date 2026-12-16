import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { ownerEmail } from "@/lib/auth/config";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  pages: { signIn: "/login", error: "/login" },
  session: { strategy: "jwt", maxAge: 12 * 60 * 60 },
  callbacks: {
    signIn({ account, profile }) {
      return (
        account?.provider === "google" &&
        profile?.email_verified === true &&
        Boolean(ownerEmail()) &&
        profile?.email?.toLowerCase() === ownerEmail()
      );
    },
  },
});
