import type { SchemaColumn } from '../types';

type SchemaPreviewProps = {
  schema: SchemaColumn[];
  sampleRows: Record<string, unknown>[];
};

export default function SchemaPreview({ schema, sampleRows }: Readonly<SchemaPreviewProps>) {
  if (!schema.length) {
    return null;
  }

  return (
    <div className="card">
      <h3>Schema Preview</h3>
      <ul>
        {schema.map((column) => (
          <li key={column.name}>
            <strong>{column.name}</strong> <span className="muted">({column.type})</span>
          </li>
        ))}
      </ul>
      {sampleRows.length > 0 && (
        <details>
          <summary>Sample rows</summary>
          <pre>{JSON.stringify(sampleRows, null, 2)}</pre>
        </details>
      )}
    </div>
  );
}
