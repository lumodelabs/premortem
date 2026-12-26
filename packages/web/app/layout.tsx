import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './globals.css';
import type { Metadata } from 'next';
import { themeScript } from '../lib/theme-script';

export const metadata: Metadata = {
  title: 'premortem: simulate a Mina transaction before you send it',
  description: 'Simulate a Mina zkApp transaction against real chain state before you send it, and find out why it would fail.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
