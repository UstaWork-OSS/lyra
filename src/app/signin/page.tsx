import type { Metadata } from 'next';
import { requestLang } from '@/lib/request-lang';
import { safeNext } from '@/lib/signin-link';
import { SignInScreen } from './_components/SignInScreen';
import { accessWords } from './copy';

export async function generateMetadata(): Promise<Metadata> {
  return { title: accessWords[await requestLang()].signIn.title, robots: { index: false } };
}

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  return (
    <main id="main" className="page">
      <SignInScreen next={safeNext(typeof next === 'string' ? next : null)} />
    </main>
  );
}
