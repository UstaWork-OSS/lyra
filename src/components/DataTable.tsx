import type { ReactNode } from 'react';

export type Column<Row> = {
  id: string;
  header: string;
  cell: (row: Row) => ReactNode;
  /** Numbers and money are aligned to the right. */
  numeric?: boolean;
};

type Props<Row> = {
  /** Says what the table holds, for screen readers. */
  caption: string;
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
};

/**
 * A table that becomes a list of labelled rows on a phone. The roles are
 * written out because browsers drop them when CSS changes a table's display.
 * Show an EmptyState instead when there are no rows.
 */
export function DataTable<Row>({ caption, columns, rows, rowKey }: Props<Row>) {
  return (
    <div className="table-wrap">
      <table className="data-table" role="table">
        <caption className="visually-hidden">{caption}</caption>
        <thead role="rowgroup">
          <tr role="row">
            {columns.map(({ id, header, numeric }) => (
              <th key={id} role="columnheader" scope="col" className={numeric ? 'num' : undefined}>
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row) => (
            <tr key={rowKey(row)} role="row">
              {columns.map(({ id, header, cell, numeric }) => (
                <td key={id} role="cell" className={numeric ? 'num' : undefined}>
                  <span className="cell-label" aria-hidden="true">
                    {header}
                  </span>
                  <div className="cell-value">{cell(row)}</div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
