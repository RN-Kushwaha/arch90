import type { Metadata } from "next";
import "./globals.css";
import { themeBootstrap } from "@/features/study-workspace/theme";
import {Toaster} from "@/components/ui/toaster";
export const metadata: Metadata = {
  title: "Arch90 · Technical Lead preparation",
  description:
    "Practice architecture decisions, active recall, and engineering leadership. Local-first interview preparation.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeBootstrap }} /></head>
      <body>{children}<Toaster /></body>
    </html>
  );
}
