import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'premortem: simulate a Mina transaction before you send it',
  description: 'Simulate a Mina zkApp transaction against real chain state before you send it, and find out why it would fail.',
};

// Set the saved theme before first paint, so dark mode does not flash. Light is the default.
const themeScript = `try{var t=localStorage.getItem('premortem-theme');document.documentElement.dataset.theme=t==='dark'?'dark':'light'}catch(e){}`;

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
