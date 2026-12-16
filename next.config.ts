import type { NextConfig } from "next";
import { publicPdfPaths } from "./src/features/ebook-reader/public-files";

const config: NextConfig = {
  serverExternalPackages: ["better-sqlite3", "node-notifier", "genkit", "@genkit-ai/google-genai"],
  env: { ARCH90_PUBLIC_PDF_CATALOG: JSON.stringify(publicPdfPaths()) },
  outputFileTracingIncludes: {
    "/api/pdf-assets/**/*": [
      "./node_modules/pdfjs-dist/{build/pdf.min.mjs,build/pdf.worker.min.mjs,cmaps/*,standard_fonts/*,wasm/*,iccs/*}",
    ],
  },
  poweredByHeader: false,
  devIndicators: false,
  async rewrites() {
    return [
      { source: "/api/prep", destination: "/api/study" },
      { source: "/pdf-reader/:book", destination: "/pdf-reader/viewer.html" },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'",
          },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};
export default config;
