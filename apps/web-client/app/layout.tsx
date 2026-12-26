import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import "./components/agents/agentChatThemes.css";
import "./components/agents/agentChatUi.css";
import "./components/agents/agentChatMobile.css";
import "./components/panelMobile.css";
import ThemeSync from "./components/theme/ThemeSync";
import QuotaBanner from "./components/QuotaBanner";
import { themeInitScript } from "./components/theme/themeCore";
import SocioAccessProvider from "./components/onboarding/SocioAccessProvider";
import SocioOnboarding from "./components/onboarding/SocioOnboarding";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Cada sección pone su nombre y la pestaña muestra "FrameGym - Rutinas", etc.
  title: {
    default: "FrameGym - Transforma tu Cuerpo",
    template: "FrameGym - %s",
  },
  description: "Ve Más allá",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        {/* Fija el tema antes del primer pintado: evita el destello del tema equivocado */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <ThemeSync />
        <SocioAccessProvider>
          {children}
          <SocioOnboarding />
        </SocioAccessProvider>
        <QuotaBanner />
      </body>
    </html>
  );
}