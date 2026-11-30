import './frontend.css';
import './theme.css';
export const metadata = {
  title: 'GadgetCompare — устройства и отзывы',
  description: 'Сравнивайте устройства, изучайте характеристики и опыт владельцев.',
};
export default function RootLayout({ children }) {
  return <html lang="ru" suppressHydrationWarning><body>{children}</body></html>;
}
