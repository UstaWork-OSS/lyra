import type { Metadata } from 'next';
import { requestLang } from '@/lib/request-lang';
import { BookScreen } from './_components/BookScreen';
import { bookWords } from './copy';
import './book.css';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata(): Promise<Metadata> {
  const { title, lead } = bookWords[await requestLang()];
  return { title, description: lead, alternates: { canonical: '/book' } };
}

export default async function BookPage({ searchParams }: Props) {
  const { service, at } = await searchParams;
  const serviceId = typeof service === 'string' ? service : undefined;
  const startsAt = typeof at === 'string' ? at : undefined;
  return (
    <main id="main" className="page">
      <BookScreen key={`${serviceId} ${startsAt}`} serviceId={serviceId} startsAt={startsAt} />
    </main>
  );
}
