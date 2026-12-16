import type { Metadata } from "next";
import { DM_Sans, Outfit } from "next/font/google";
import type { ReactNode } from "react";

import "@/app/globals.css";

const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans" });
const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit" });

export const metadata: Metadata = {
  title: "Órbita Office",
  description: "Transforme anotações de reunião em uma lista de ações.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={`${dmSans.variable} ${outfit.variable}`}>
      <body className="min-h-dvh bg-canvas font-sans text-navy antialiased">{children}</body>
    </html>
  );
}
