import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'LINE Super Chatbot — แอดมิน',
  description: 'ระบบแชทบอทขายอัตโนมัติ + ใบเสนอราคา (LINE + AI)',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  );
}
