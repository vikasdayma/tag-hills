import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Business OS — Operating System for Modern Enterprise",
  description: "Unified Business Management, Realtime Spreadsheets, Automation & AI Platform",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full">
      <body className="h-full antialiased bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
