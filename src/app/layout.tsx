import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { ToastProvider } from '@/components/ui/toast';
import { THEME_SCRIPT } from '@/lib/theme';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });

function siteUrl(): URL | undefined {
  const raw = process.env.NEXT_PUBLIC_APP_URL ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '');
  try {
    return raw ? new URL(raw) : undefined;
  } catch {
    return undefined;
  }
}

// The tab icon (icon.png, apple-icon.png, favicon.ico) and the link preview
// (opengraph-image.png) are picked up automatically from src/app/.
export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: {
    default: 'TripSplit: Plan together. Travel together. Split fairly.',
    template: '%s | TripSplit',
  },
  description:
    'Collaborative group trip planning with multi-stop routes, shared expenses and a fair, minimal settlement at the end.',
  applicationName: 'TripSplit',
  openGraph: {
    title: 'TripSplit',
    description: 'Share the journey, split the cost. Group trip planning with fair, automatic settlement.',
    siteName: 'TripSplit',
    type: 'website',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f9f7f4' },
    { media: '(prefers-color-scheme: dark)', color: '#0c1220' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The theme script sets the `dark` class before React loads, so the
    // server and browser markup differ on this one attribute by design.
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="font-sans">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
