import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthProvider } from '../context/AuthContext';
import { OfflineProvider } from '../context/OfflineContext';
import Navbar from '../components/Navbar';
import { AccessibilityToolbar } from '../components/accessibility/AccessibilityToolbar';
import PwaRegister from '../components/PwaRegister';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Health Center Hub — Patient-Controlled Healthcare Platform',
  description: 'Secure, consent-based healthcare platform connecting patients, doctors, and hospitals.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Health Center Hub',
  },
};

export const viewport: Viewport = {
  themeColor: '#0d9488',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-slate-950 text-slate-100 antialiased min-h-screen flex flex-col font-sans">
        <AuthProvider>
          <OfflineProvider>
            <PwaRegister />
            <AccessibilityToolbar />
            <Navbar />
            <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
              {children}
            </main>
          </OfflineProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
