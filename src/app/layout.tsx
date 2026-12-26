import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { cookies, headers } from "next/headers";
import { resolveMetadataBase } from "@/lib/metadata-base";
import {
  APP_CHROME_COLORS,
  FIRST_PAINT_STYLE,
  GLARE_BOOTSTRAP_SCRIPT,
  GLARE_COOKIE_NAME,
  GLARE_ON_VALUE,
  THEME_BOOTSTRAP_SCRIPT,
  THEME_COOKIE_NAME,
} from "@/lib/theme";
import { AppAnnouncements } from "@/components/app-announcements";
import { OverlayRoot } from "@/components/wf/overlay-root";
import { PRIVATE_APP_ROBOTS_METADATA } from "@/lib/crawler-policy";
import { BRAND_DESCRIPTION, BRAND_NAME } from "@/lib/brand";
import { startupImages } from "./icons/startup-images";
import "./globals.css";
import "./ward-flow-v9-tokens.css";
import "./ward-flow-print.css";

const geistSans = localFont({
  src: "../fonts/geist-latin.woff2",
  variable: "--font-geist-sans",
  display: "swap",
  // next/font/local only emits font-weight when this is set. The vendored
  // WOFF2s are variable (wght 100–900); without the range, @font-face has no
  // font-weight and browsers faux-bold headings.
  weight: "100 900",
});

const geistMono = localFont({
  src: "../fonts/geist-mono-latin.woff2",
  variable: "--font-geist-mono",
  display: "swap",
  weight: "100 900",
  // The mono face is only used deep in the UI (tabular figures, `kbd`, code) and
  // never in initial/LCP text, so don't preload it on every route — it competes
  // for the critical-path connection. It still loads on-demand via `swap` when
  // first painted, while the body sans face remains preloaded for LCP text.
  // Fallback font metrics and tabular feature declarations prevent late reflow
  // across tabular figures, bed numbers, and timestamps when the font swaps in.
  preload: false,
  adjustFontFallback: "Arial",
  fallback: [
    "ui-monospace",
    "SFMono-Regular",
    "Roboto Mono",
    "Menlo",
    "Monaco",
    "Consolas",
    "Liberation Mono",
    "Courier New",
    "monospace",
  ],
  declarations: [{ prop: "font-feature-settings", value: "'tnum' 1, 'zero' 1" }],
});

// Digits only (LE-01, D-520): `--wf-mono` draws figures in Geist Mono and leaves letters and spaces to
// Geist Sans, so "2 d 14 h" and "11:00 pm" lose their wide gaps. Same file as above, one download.
const geistDigits = localFont({
  src: "../fonts/geist-mono-latin.woff2",
  variable: "--font-geist-digits",
  display: "swap",
  weight: "100 900",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-feature-settings", value: "'tnum' 1, 'zero' 1" },
    { prop: "unicode-range", value: "U+0030-003A" },
  ],
});

const baseMetadata: Metadata = {
  applicationName: BRAND_NAME,
  title: BRAND_NAME,
  description: BRAND_DESCRIPTION,
  // INV-A18-104 (14 Nov 2026): a shared link previews the product. Every signed-out address lands on
  // Sign in, whose tab title would otherwise be the preview; pages inherit this unless they set their own.
  openGraph: { title: BRAND_NAME, description: BRAND_DESCRIPTION },
  twitter: { title: BRAND_NAME, description: BRAND_DESCRIPTION },
  robots: PRIVATE_APP_ROBOTS_METADATA,
  // D-189 item 5: the crisis numbers are copy-only ("Not checked"), so iOS Safari must not turn
  // them into call links.
  formatDetection: { telephone: false },
  appleWebApp: {
    capable: true,
    title: BRAND_NAME,
    // "default" lets iOS pick status bar text that reads on the page. "black-translucent" forced
    // white text, which disappeared on the light theme.
    statusBarStyle: "default",
    // iOS launch screens for current iPhones (app/icons/startup-images.ts), so a Home Screen launch
    // opens on the brand mark instead of a blank flash.
    startupImage: startupImages(),
  },
};

/**
 * Generates application metadata with a request-aware base URL.
 *
 * @returns The application metadata, including its resolved base URL.
 */
export async function generateMetadata(): Promise<Metadata> {
  const allowRequestOrigin = process.env.NODE_ENV !== "production";
  const requestHeaders = await headers();
  const metadataHeaders = allowRequestOrigin ? requestHeaders : new Headers();
  return {
    ...baseMetadata,
    metadataBase: resolveMetadataBase(metadataHeaders, {
      configuredSiteUrl: process.env.NEXT_PUBLIC_SITE_URL,
      trustedDeploymentDomain: process.env.RAILWAY_PUBLIC_DOMAIN,
      allowRequestOrigin,
    }),
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: APP_CHROME_COLORS.light },
    { media: "(prefers-color-scheme: dark)", color: APP_CHROME_COLORS.dark },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Per-request CSP nonce set by src/proxy.ts. Next.js stamps its own scripts
  // automatically, but the hand-authored theme-flash <script> below is ours, so
  // it must carry the nonce explicitly or the strict script-src blocks it (a
  // silent runtime failure: theme flash returns). Reading headers() opts the app
  // into dynamic rendering — inherent to nonce-based CSP.
  const requestHeaders = await headers();
  const nonce = requestHeaders.get("x-nonce") ?? undefined;
  const cookieStore = await cookies();
  const clinicalTheme = cookieStore.get(THEME_COOKIE_NAME)?.value;
  // A pinned theme is painted on the server too, so the tokens that follow data-theme and the legacy
  // .dark layers agree from the first byte. Glare mode is painted the same way, and is a light
  // canvas only, so it paints light whatever the stored theme.
  const glareMode = cookieStore.get(GLARE_COOKIE_NAME)?.value === GLARE_ON_VALUE ? "glare" : undefined;
  const isDark = !glareMode && clinicalTheme === "dark";
  const themeClass = isDark ? "dark" : "";
  const pinnedTheme = glareMode
    ? "light"
    : clinicalTheme === "light" || clinicalTheme === "dark"
      ? clinicalTheme
      : undefined;

  return (
    <html
      lang="en-AU"
      className={`${geistSans.variable} ${geistMono.variable} ${geistDigits.variable} h-full antialiased ckb-v2 ${themeClass}`}
      data-theme={pinnedTheme}
      data-mode={glareMode}
      suppressHydrationWarning
    >
      <head>
        {/* Item 12 (13 Nov 2026): the dark canvas from the very first frame, before any stylesheet
            arrives (FIRST_PAINT_STYLE in src/lib/theme.ts). style-src allows inline styles. */}
        <style dangerouslySetInnerHTML={{ __html: FIRST_PAINT_STYLE }} />
      </head>
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        {/* Applies the resolved theme before first paint on every route (standalone
            pages don't mount useTheme, and hydration-time toggling flashes light).
            Mirrors resolveThemePreference in src/lib/theme.ts: stored choice wins,
            otherwise the OS preference. Keys must match src/lib/theme-client.ts.
            The Glare block applies data-mode="glare" the same way. */}
        <script
          nonce={nonce}
          // Next.js strips the nonce from the client payload (so scripts can't
          // read it), which reads as a hydration mismatch on this attribute.
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: `${THEME_BOOTSTRAP_SCRIPT}${GLARE_BOOTSTRAP_SCRIPT}`,
          }}
        />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-[max(0.75rem,env(safe-area-inset-left))] focus:top-[max(0.75rem,env(safe-area-inset-top))] focus:z-[100] focus:rounded-lg focus:border focus:border-[color:var(--border-lux)] focus:bg-[color:var(--surface-raised)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[color:var(--text)] focus:shadow-[var(--shadow-elevated)]"
        >
          Skip to main content
        </a>
        <AppAnnouncements />
        <OverlayRoot />
        {children}
      </body>
    </html>
  );
}
