import { useMemo, useState } from 'react';

type DataTableProps = {
  rows: Record<string, unknown>[];
};

const PAGE_SIZE = 10;

function formatCellValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }

  if (typeof value === 'object') {
    return JSON.stringify(value);
  }

  if (typeof value === 'string') {
    return value;
  }

  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return `${value}`;
  }

  return '[unsupported]';
}

export default function DataTable({ rows }: Readonly<DataTableProps>) {
  const [page, setPage] = useState(1);
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return rows.slice(start, start + PAGE_SIZE);
  }, [currentPage, rows]);

  if (!rows.length) {
    return null;
  }

  return (
    <div className="card table-wrap">
      <h3>Data</h3>
      <table>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {pagedRows.map((row) => {
            const rowKey = JSON.stringify(columns.map((column) => row[column]));
            return (
            <tr key={rowKey}>
              {columns.map((column) => (
                <td key={column}>{formatCellValue(row[column])}</td>
              ))}
            </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length > PAGE_SIZE && (
        <div className="row" style={{ marginTop: '8px', justifyContent: 'space-between' }}>
          <button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={currentPage <= 1}>
            Previous
          </button>
          <span className="muted">
            Page {currentPage} of {totalPages}
          </span>
          <button
            type="button"
            style={{color: "black"}}
            onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
            disabled={currentPage >= totalPages}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
