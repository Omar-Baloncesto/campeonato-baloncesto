import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import Torneos from './components/Torneos';
import Navigation from "./components/Navigation";
import MobileNav from "./components/MobileNav";
import ScrollToTop from "./components/ScrollToTop";
import ThemeProvider from "./components/ThemeProvider";
import ToastProvider from "./components/ToastProvider";
import ConnectionStatus from "./components/ConnectionStatus";
import VisitTracker from "./components/VisitTracker";
import TeamColorsProvider from "./components/TeamColorsProvider";
import { SITE_URL } from "./lib/constants";

const geistSans = localFont({
  src: "../public/fonts/GeistVF.woff2",
  variable: "--font-geist-sans",
});

const geistMono = localFont({
  src: "../public/fonts/GeistMonoVF.woff2",
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Campeonato Baloncesto Cúcuta",
    template: "%s · Campeonato Baloncesto Cúcuta",
  },
  description:
    "Campeonato de Baloncesto de Cúcuta. Posiciones, fixture, estadísticas, asistencias y bracket.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Baloncesto",
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <meta name="theme-color" content="#F5B800" />
        <script dangerouslySetInnerHTML={{ __html: `try{if(localStorage.getItem('theme')==='light')document.documentElement.classList.add('light')}catch(e){}` }} />
      </head>
      <body className="min-h-full flex flex-col">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[9999] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-gold focus:text-black focus:font-semibold focus:text-sm focus:shadow-lg"
        >
          Saltar al contenido
        </a>
        <ThemeProvider>
          <ToastProvider>
            <Torneos enabled={Boolean(process.env.TORNEO_SUPABASE_URL)}>
            <TeamColorsProvider>
            <ConnectionStatus />
            <VisitTracker />
            <Navigation />
            <main id="main-content" className="flex-1">
              {children}
            </main>
            <footer className="py-5 text-center border-t border-border-subtle">
          {process.env.TORNEO_SUPABASE_URL && <a href="/gestion" className="inline-block text-sm font-semibold mb-3 underline">Administrar campeonato</a>}
              <div className="text-[11px] text-text-muted/60 tracking-[0.25em] uppercase flex items-center justify-center gap-4">
                <span>Campeonato · Baloncesto · Cúcuta</span>
                <a
                  href="/admin"
                  aria-label="Acceder al panel de administración"
                  className="text-text-muted/40 hover:text-gold transition-colors font-mono text-[11px] leading-none"
                >
                  V
                </a>
              </div>
            </footer>
            <MobileNav />
            <ScrollToTop />
            </TeamColorsProvider>
            </Torneos>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
