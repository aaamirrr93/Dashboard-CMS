import type { Metadata } from "next";
import localFont from "next/font/local";
import { ThemeProvider } from "@/app/providers/theme-provider";
import { WorkspaceProvider } from "@/features/workspace/workspace-provider";
import "./globals.css";

/**
 * Fonts are bundled from `app/fonts` instead of fetched from Google Fonts at
 * build time, so `next build` works without network access.
 */
const dmSans = localFont({
  src: "./fonts/dm-sans-latin.woff2",
  variable: "--font-dm-sans",
  weight: "100 1000",
  display: "swap",
});

const geistMono = localFont({
  src: "./fonts/geist-mono-latin.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Forma CMS — Your content, beautifully connected",
    template: "%s · Forma CMS",
  },
  description:
    "Forma CMS is a structured content workspace: model content types, write entries, manage media and deliver your content to any experience.",
  icons: {
    icon: "/icons/forma-favicon.png",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${dmSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-canvas font-sans text-ink selection:bg-violet-200 dark:selection:bg-violet-900">
        <ThemeProvider>
          <WorkspaceProvider>{children}</WorkspaceProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
