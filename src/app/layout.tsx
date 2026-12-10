import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "CAREMO MOTORS", template: "%s · CAREMO MOTORS" },
  description: "Vehículos seleccionados, financiamiento y servicio en República Dominicana.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es-DO" className={archivo.variable}>
      <body>{children}</body>
    </html>
  );
}
