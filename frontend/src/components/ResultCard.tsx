type ResultCardProps = {
  sql?: string;
  insight?: string;
  executionMs?: number;
};

export default function ResultCard({ sql, insight, executionMs }: Readonly<ResultCardProps>) {
  if (!sql && !insight) {
    return null;
  }

  return (
    <div className="card">
      <h3>Result</h3>
      {insight && <p>{insight}</p>}
      {sql && (
        <details>
          <summary>Generated SQL</summary>
          <pre>{sql}</pre>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(sql);
            }}
          >
            Copy SQL
          </button>
        </details>
      )}
      {executionMs !== undefined && <p className="muted">Execution: {executionMs} ms</p>}
    </div>
  );
}
