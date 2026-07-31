import './globals.css';

export const metadata = {
  title: 'Check-In | Online Menu',
  description: 'Check-In restaurant online menu with WhatsApp ordering.',
};

export default function RootLayout({ children }) {
  return (
   <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
