import './globals.css';
import PrefsProvider from './PrefsProvider';
import { bootScript } from '../lib/prefs';
export const metadata = { title: 'Chativa | Dashboard' };
export default function Layout({ children }) {
  return <html lang="en" data-theme="light" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: bootScript }} /></head>
    <body><PrefsProvider>{children}</PrefsProvider></body>
  </html>;
}
