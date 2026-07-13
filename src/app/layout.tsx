import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ludo LLM Arena",
  description:
    "Watch 4 frontier LLMs play Ludo against each other, then compare how each model reasons.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
