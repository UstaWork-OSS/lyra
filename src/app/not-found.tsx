import Link from 'next/link';
import { words } from '@/lib/copy';
import { requestLang } from '@/lib/request-lang';

export default async function NotFound() {
  const { notFound } = words[await requestLang()];
  return (
    <main id="main" className="page">
      <section className="empty-state" aria-labelledby="not-found-title">
        <h1 id="not-found-title">{notFound.title}</h1>
        <p>{notFound.body}</p>
        <Link className="btn btn-primary" href="/">
          {notFound.action}
        </Link>
      </section>
    </main>
  );
}
