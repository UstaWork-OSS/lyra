'use client';

import { useLang } from '@/components/LangProvider';
import { fill } from '@/lib/copy';
import { adminWords } from '../copy';

type Props = {
  /** How many there are in all, in words. */
  summary: string;
  page: number;
  total: number;
  pageSize: number;
  onChange: (page: number) => void;
};

/** The foot of a list that comes in pages. */
export function Pager({ summary, page, total, pageSize, onChange }: Props) {
  const { lang } = useLang();
  const t = adminWords[lang].pager;
  const pages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  return (
    <div className="pagination">
      <span role="status">
        {summary}
        {pages > 1 ? ` · ${fill(t.place, { page, pages })}` : null}
      </span>
      {pages > 1 || page > 1 ? (
        <div className="cluster">
          <button type="button" className="btn btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
            {t.previous}
          </button>
          <button type="button" className="btn btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
            {t.next}
          </button>
        </div>
      ) : null}
    </div>
  );
}
