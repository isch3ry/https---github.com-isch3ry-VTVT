import '../style.css';

export const metadata = {
  title: 'GadgetCompare — каталог гаджетов',
};

export default function RootLayout({ children }) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}