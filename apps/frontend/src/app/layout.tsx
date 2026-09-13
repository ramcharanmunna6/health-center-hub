import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '../context/AuthContext';
import Navbar from '../components/Navbar';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Health Center Hub — Patient-Controlled Healthcare Platform',
  description: 'Secure, consent-based healthcare platform connecting patients, doctors, and hospitals.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-800 antialiased">
        <AuthProvider>
          <Navbar />
          <main>{children}</main>
        </AuthProvider>
      </body>
    </html>
  );
}
