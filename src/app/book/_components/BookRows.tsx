export type Row = { label: string; value: string };

export function BookRows({ rows }: { rows: Row[] }) {
  return (
    <dl>
      {rows.map(({ label, value }) => (
        <div key={label} className="book-row">
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
