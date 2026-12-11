import './globals.css';
import type { Metadata } from 'next';
import { TestPriceScript } from '@abconvert/headless/react';

export const metadata: Metadata = {
  title: 'Reference Store',
  metadataBase: new URL(process.env.SITE_URL || 'http://localhost:3000'),
};

// <html>, <head> and <body> only. The script in the head shows each visitor
// the price of their own test group before the page paints.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <TestPriceScript />
      </head>
      <body>{children}</body>
    </html>
  );
}
