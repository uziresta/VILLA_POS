import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VILLA_POS — Property & Booking Admin",
  description: "Short-term rental property and booking management dashboard",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
