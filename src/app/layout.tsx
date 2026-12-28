import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { LangProvider } from '@/components/LangProvider';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { SkipLink } from '@/components/SkipLink';
import { StudioProvider } from '@/components/StudioProvider';
import { ToastProvider } from '@/components/ToastProvider';
import { words } from '@/lib/copy';
import { appUrl } from '@/lib/env';
import { studioToday } from '@/lib/format';
import { requestLang } from '@/lib/request-lang';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const { product } = words[await requestLang()];
  return {
    metadataBase: appUrl(),
    title: { default: product.title, template: `%s · ${product.name}` },
    description: product.purpose,
    openGraph: { type: 'website', siteName: product.name, title: product.title, description: product.purpose },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#F5F8FC',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const lang = await requestLang();
  return (
    <html lang={lang}>
      <body>
        <LangProvider initial={lang}>
          <StudioProvider>
            <SkipLink />
            <ToastProvider>
              <SiteHeader />
              {children}
              <SiteFooter year={studioToday().slice(0, 4)} />
            </ToastProvider>
          </StudioProvider>
        </LangProvider>
      </body>
    </html>
  );
}
