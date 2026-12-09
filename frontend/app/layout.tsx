import type { Metadata } from "next";
import { Manrope, Outfit } from "next/font/google";
import { Shell } from "@/components/Shell";
import "./globals.css";

const display = Outfit({ subsets: ["latin"], variable: "--font-display" });
const body = Manrope({ subsets: ["latin"], variable: "--font-body" });

export const metadata: Metadata = {
  title: {
    default: "Pelototal",
    template: "%s · Pelototal",
  },
  description: "Análisis de partidos, rendimiento y predicciones estadísticas de fútbol.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
      <body className="font-body" suppressHydrationWarning>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
