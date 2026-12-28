'use client';

import { useLang } from '@/components/LangProvider';
import { useStudio } from '@/components/StudioProvider';
import { manageWords } from '../copy';

/** How to reach the studio, with whatever it has filled in. */
export function StudioContact() {
  const { lang } = useLang();
  const business = useStudio().data?.business;
  if (!business || !(business.phone || business.email || business.address)) return null;
  return (
    <section className="card stack stack-2" aria-labelledby="manage-contact-title">
      <h2 id="manage-contact-title" className="title-lg">
        {manageWords[lang].contact}
      </h2>
      {business.phone ? (
        <p className="num">
          <a href={`tel:${business.phone.replace(/[^\d+]/g, '')}`}>{business.phone}</a>
        </p>
      ) : null}
      {business.email ? (
        <p>
          <a href={`mailto:${business.email}`}>{business.email}</a>
        </p>
      ) : null}
      {business.address ? <p>{business.address}</p> : null}
    </section>
  );
}
