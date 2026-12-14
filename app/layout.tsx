import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_BASE_URL ?? "http://localhost:3000"),
  title: "Mai Kudi, the refund agent",
  description: "Pay, ask for a refund, and watch an AI agent settle it within the rules.",
  openGraph: {
    title: "Mai Kudi, the refund agent",
    description: "Pay, ask for a refund, and watch an AI agent settle it within the rules.",
    images: ["/og.png"]
  },
  twitter: { card: "summary_large_image", images: ["/og.png"] }
};

export const viewport: Viewport = { themeColor: "#0F3D2A", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Poppins:wght@600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;700&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
