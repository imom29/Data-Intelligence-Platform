import { useEffect, useMemo, useRef, useState } from 'react';

import { listDatasets, runQuery, uploadCsv } from './api/client';
import ChartPanel from './components/ChartPanel';
import ClarifyDialog from './components/ClarifyDialog';
import DataTable from './components/DataTable';
import ErrorCard from './components/ErrorCard';
import ResultCard from './components/ResultCard';
import SchemaPreview from './components/SchemaPreview';
import type { DatasetItem, QueryResponse, SchemaColumn } from './types';

type HistoryItem = {
  id: string;
  query: string;
};

type ChatTurn = {
  id: string;
  userQuery: string;
  isLoading: boolean;
  showSql: boolean;
  followUps?: string[];
  result?: QueryResponse;
  error?: string;
};

const EXAMPLE_QUERIES = [
  'Summarize latest sales',
  'Compare Q3 and Q4 trends',
  'Anomaly report: APAC',
  'Projected vs Actuals',
];

function toHumanLabel(value?: string): string | undefined {
  if (!value) {
    return undefined;
  }

  const withCamelCaseSpaced = value.replaceAll(/([a-z0-9])([A-Z])/g, '$1 $2');
  const withSeparatorsSpaced = withCamelCaseSpaced.replaceAll(/[_-]+/g, ' ');
  return withSeparatorsSpaced
    .trim()
    .split(/\s+/)
    .join(' ')
    .toLowerCase();
}

function pickPreferredColumns(result: QueryResponse): { dimension?: string; metric?: string } {
  const firstRow = result.rows[0];
  const columns = firstRow ? Object.keys(firstRow) : [];

  const isNumericColumn = (column: string) =>
    result.rows.some((row) => typeof row[column] === 'number' && Number.isFinite(row[column] as number));

  const metric = result.chart_config?.y ?? columns.find(isNumericColumn);
  const dimension = result.chart_config?.x ?? columns.find((column) => column !== metric) ?? columns[0];

  return {
    dimension: toHumanLabel(dimension),
    metric: toHumanLabel(metric),
  };
}

function buildFollowUpQuestions(query: string, result: QueryResponse): string[] {
  if (result.status && result.status !== 'success') {
    return [];
  }

  const { dimension, metric } = pickPreferredColumns(result);
  let contextualSuggestions: string[];
  if (metric && dimension) {
    contextualSuggestions = [
      `Show top 10 ${dimension} by ${metric}`,
      `Which ${dimension} has the highest ${metric}?`,
      `Break down ${metric} trend by ${dimension}`,
    ];
  } else if (metric) {
    contextualSuggestions = [
      `What is the average ${metric}?`,
      `Show highest and lowest ${metric}`,
      `How does ${metric} change over time?`,
    ];
  } else {
    contextualSuggestions = [
      `Can you summarize the key findings from this result?`,
      `Filter this result to the most recent period`,
      `What anomalies stand out in this data?`,
    ];
  }

  const suggestions: string[] = [
    ...contextualSuggestions,
    `Can you explain this result in more detail?`,
    `What should I investigate next based on this?`,
  ];

  const uniqueSuggestions = suggestions.filter(
    (suggestion, index) =>
      suggestion.trim().toLowerCase() !== query.trim().toLowerCase() &&
      suggestions.findIndex((candidate) => candidate.toLowerCase() === suggestion.toLowerCase()) === index,
  );

  return uniqueSuggestions.slice(0, 3);
}

export default function App() {
  const [datasetId, setDatasetId] = useState<string>('');
  const [datasets, setDatasets] = useState<DatasetItem[]>([]);
  const [schema, setSchema] = useState<SchemaColumn[]>([]);
  const [sampleRows, setSampleRows] = useState<Record<string, unknown>[]>([]);
  const [queryResult, setQueryResult] = useState<QueryResponse | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [chatThreads, setChatThreads] = useState<Record<string, ChatTurn[]>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>('');
  const [showSchema, setShowSchema] = useState(false);
  const [showAllFields, setShowAllFields] = useState(false);
  const [schemaSearch, setSchemaSearch] = useState('');
  const [view, setView] = useState<'workspace' | 'chat'>('workspace');
  const [chatDraft, setChatDraft] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const items = await listDatasets();
        setDatasets(items);
        if (items.length > 0) {
          setDatasetId(items[0].id);
          setSchema(items[0].schema_json);
        }
      } catch {
        // Backend may not be up yet.
      }
    })();
  }, []);

  const selectedDataset = useMemo(() => datasets.find((item) => item.id === datasetId), [datasetId, datasets]);
  const schemaPreviewColumns = useMemo(() => selectedDataset?.schema_json.slice(0, 4) ?? [], [selectedDataset]);
  const filteredSchemaFields = useMemo(() => {
    const fields = selectedDataset?.schema_json ?? [];
    const search = schemaSearch.trim().toLowerCase();
    if (!search) {
      return fields;
    }

    return fields.filter(
      (column) => column.name.toLowerCase().includes(search) || column.type.toLowerCase().includes(search),
    );
  }, [schemaSearch, selectedDataset]);
  const activeThread = useMemo(() => chatThreads[datasetId] ?? [], [chatThreads, datasetId]);

  const handleUpload = async (file: File) => {
    setLoading(true);
    setError('');
    try {
      const response = await uploadCsv(file);
      setDatasetId(response.dataset_id);
      setSchema(response.schema);
      setSampleRows(response.sample_rows);
      setQueryResult(null);
      const items = await listDatasets();
      setDatasets(items);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Upload failed');
    } finally {
      setLoading(false);
    }
  };

  const handleQuery = async (query: string) => {
    if (!datasetId) {
      setError('Upload or select a dataset first.');
      return;
    }

    setLoading(true);
    setError('');
    const turnId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setChatThreads((current) => ({
      ...current,
      [datasetId]: [
        ...(current[datasetId] ?? []),
        {
          id: turnId,
          userQuery: query,
          isLoading: true,
          showSql: false,
        },
      ],
    }));

    try {
      const result = await runQuery(datasetId, query);
      setQueryResult(result);
      setHistory((current) => [{ id: result.query_id, query }, ...current].slice(0, 20));
      setChatThreads((current) => ({
        ...current,
        [datasetId]: (current[datasetId] ?? []).map((turn) =>
          turn.id === turnId
            ? {
                ...turn,
                isLoading: false,
                followUps: buildFollowUpQuestions(query, result),
                result,
                error: undefined,
              }
            : turn,
        ),
      }));
    } catch (queryError) {
      const errorMessage = queryError instanceof Error ? queryError.message : 'Query failed';
      setError(errorMessage);
      setChatThreads((current) => ({
        ...current,
        [datasetId]: (current[datasetId] ?? []).map((turn) =>
          turn.id === turnId
            ? {
                ...turn,
                isLoading: false,
                error: errorMessage,
              }
            : turn,
        ),
      }));
    } finally {
      setLoading(false);
    }
  };

  const toggleTurnSql = (turnId: string) => {
    if (!datasetId) {
      return;
    }

    setChatThreads((current) => ({
      ...current,
      [datasetId]: (current[datasetId] ?? []).map((turn) =>
        turn.id === turnId
          ? {
              ...turn,
              showSql: !turn.showSql,
            }
          : turn,
      ),
    }));
  };

  const sendDraftQuery = () => {
    if (!chatDraft.trim()) {
      return;
    }

    void handleQuery(chatDraft.trim());
    setChatDraft('');
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand" aria-label="apicem partners">
          <span className="brand-primary">apicem</span>
          <span className="brand-secondary">partners</span>
        </div>
        <button className="btn-primary full">+ New Analysis</button>

        <nav className="menu">
          <a className={view === 'workspace' ? 'active' : ''} onClick={() => setView('workspace')}>
            Datasets
          </a>
          <a>Saved Queries</a>
          <a>Model Library</a>
          <a>API Keys</a>
          <a>Audit Logs</a>
        </nav>

        <div className="dataset-section">Datasets</div>
        <div className="sidebar-list">
          {datasets.slice(0, 6).map((dataset) => (
            <div
              key={dataset.id}
              className={`dataset-item ${dataset.id === datasetId ? 'active' : ''}`}
              onClick={() => {
                setDatasetId(dataset.id);
                setSchema(dataset.schema_json);
                setView('chat');
              }}
            >
              <div className="ds-name">{dataset.name}</div>
              <div className="ds-meta">
                {dataset.row_count.toLocaleString()} rows · {dataset.schema_json.length} cols
              </div>
            </div>
          ))}
        </div>

        <div className="history-section">Query History</div>
        <div className="sidebar-list sidebar-history">
          {history.slice(0, 6).map((item) => (
            <div key={item.id} className="history-item">
              <div className="history-q">{item.query}</div>
              <div className="history-t">just now</div>
            </div>
          ))}
          {history.length === 0 && <div className="history-t">No previous queries</div>}
        </div>

        <div className="sidebar-footer">
          <span>Documentation</span>
          <span>Support</span>
        </div>
      </aside>

      <main className={`workspace ${view === 'chat' ? 'workspace-chat' : ''}`}>
        <header className="topbar">
          <div className="tabs nav-tabs">
            <button className={view === 'workspace' ? 'tab-active' : ''} onClick={() => setView('workspace')}>
              Workspace
            </button>
            <button className={view === 'chat' ? 'tab-active' : ''} onClick={() => setView('chat')}>
              Chat
            </button>
            <button disabled>Dashboard</button>
            <button disabled>Admin</button>
          </div>
          <div className="status-pill">System Ready</div>
        </header>

        {view === 'workspace' && (
          <>
            <section className="hero-grid">
              <div className="panel upload-panel">
                <p className="eyebrow">INGESTION HUB</p>
                <h1>Data Workspace</h1>
                <div className="dropzone">
                  <h2>Drop your intelligence here</h2>
                  <p>Support for CSV. Maximum file size 50 MB for MVP.</p>
                  <div className="actions">
                    <button
                      className="btn-secondary"
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={loading}
                    >
                      Select Files
                    </button>
                    <button className="btn-ghost" type="button" disabled>
                      Connect DB
                    </button>
                  </div>
                  <input
                    ref={fileInputRef}
                    className="hidden-input"
                    type="file"
                    accept=".csv"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) {
                        void handleUpload(file);
                      }
                    }}
                  />
                  <div className="meta-strip">
                    <span>Auto-schema</span>
                    <span>Metadata extraction</span>
                    <span>Type detection</span>
                  </div>
                </div>
              </div>

              <div className="right-rail">
                <div className="panel">
                  <h3>Pipeline Health</h3>
                  <div className="metric-row">
                    <span>Extraction Accuracy</span>
                    <strong>99.2%</strong>
                  </div>
                  <div className="bar"><span style={{ width: '99.2%' }} /></div>
                  <div className="metric-row">
                    <span>Schema Mapping</span>
                    <strong>87.5%</strong>
                  </div>
                  <div className="bar bar-alt"><span style={{ width: '87.5%' }} /></div>
                  <div className="stats-grid">
                    <div>
                      <small>Rows Total</small>
                      <strong>{datasets.reduce((sum, dataset) => sum + dataset.row_count, 0).toLocaleString()}</strong>
                    </div>
                    <div>
                      <small>Total Assets</small>
                      <strong>{datasets.length}</strong>
                    </div>
                  </div>
                </div>

                <div className="panel">
                  <h3>Real-time Insights</h3>
                  <ul className="insights-list">
                    <li>Detected recently uploaded sources and inferred column types.</li>
                    <li>Metadata quality checks passed for active dataset.</li>
                    <li>Ready for natural language analysis.</li>
                  </ul>
                </div>
              </div>
            </section>

            <section className="panel uploads-panel">
              <div className="uploads-head">
                <h2>Recent Uploads</h2>
              </div>
              {datasets.length === 0 && <p className="muted">No datasets yet. Upload your first CSV.</p>}
              {datasets.map((dataset) => (
                <div key={dataset.id} className="upload-item">
                  <div>
                    <h4>{dataset.name}</h4>
                    <p className="muted">
                      {dataset.row_count.toLocaleString()} rows • {new Date(dataset.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="upload-stats">
                    <span className="ok">HEALTH Optimal</span>
                    <span>COLUMNS {dataset.schema_json.length}</span>
                  </div>
                  <div className="upload-actions">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        setDatasetId(dataset.id);
                        setSchema(dataset.schema_json);
                        setSampleRows([]);
                        setError('');
                        setView('chat');
                      }}
                    >
                      Chat
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => {
                        setDatasetId(dataset.id);
                        setSchema(dataset.schema_json);
                        setShowSchema((current) => !current);
                      }}
                    >
                      View Schema
                    </button>
                  </div>
                </div>
              ))}
            </section>

            {showSchema && <SchemaPreview schema={schema} sampleRows={sampleRows} />}
          </>
        )}

        {view === 'chat' && (
          <section className="chat-shell">
            <div className="chat-topbar panel">
              <div className="schema-toprow">
                <div className="schema-pill">
                  <span>{selectedDataset?.name ?? 'No dataset selected'} schema</span>
                </div>
                {!!selectedDataset?.schema_json.length && (
                  <button className="schema-view-btn" type="button" onClick={() => setShowAllFields((current) => !current)}>
                    {showAllFields ? 'Hide fields' : `View all fields (${selectedDataset.schema_json.length})`}
                  </button>
                )}
              </div>
              <div className="schema-cols">
                {schemaPreviewColumns.map((column) => (
                  <span key={column.name} className="col-tag">
                    {column.name}
                  </span>
                ))}
              </div>

              {showAllFields && (
                <div className="schema-panel">
                  <div className="schema-panel-head">
                    <input
                      type="text"
                      className="schema-search"
                      value={schemaSearch}
                      placeholder="Search fields..."
                      onChange={(event) => setSchemaSearch(event.target.value)}
                    />
                    <span className="schema-count">
                      {filteredSchemaFields.length} / {selectedDataset?.schema_json.length ?? 0} fields
                    </span>
                  </div>
                  <div className="schema-field-grid">
                    {filteredSchemaFields.map((column) => (
                      <div key={column.name} className="schema-field-chip">
                        <span>{column.name}</span>
                        <small>{column.type}</small>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="chat-area panel">
              <div className="suggest-row">
                {EXAMPLE_QUERIES.map((query) => (
                  <button key={query} className="suggest-chip" type="button" onClick={() => void handleQuery(query)}>
                    {query}
                  </button>
                ))}
              </div>

              {activeThread.map((turn) => (
                <div key={turn.id}>
                  <div className="msg msg-user">
                    <div className="bubble">{turn.userQuery}</div>
                  </div>

                  <div className="msg msg-ai">
                    <div className="ai-avatar">
                      <span>AI</span>
                    </div>
                    <div className="ai-content">
                      {turn.isLoading && (
                        <div className="typing">
                          <span />
                          <span />
                          <span />
                        </div>
                      )}

                      {turn.error && (
                        <div className="clarify-card">
                          <div className="clarify-title">Query error</div>
                          <div>{turn.error}</div>
                        </div>
                      )}

                      {turn.result?.status === 'clarify' && (
                        <div className="clarify-card">
                          <div className="clarify-title">Could you clarify?</div>
                          <div>{turn.result.message}</div>
                        </div>
                      )}

                      {turn.result && turn.result.status !== 'clarify' && (
                        <>
                          <div className="insight-card">
                            <div className="insight-text">{turn.result.insight ?? 'No insight available.'}</div>
                            {turn.result.sql && (
                              <>
                                <button className="sql-toggle" type="button" onClick={() => toggleTurnSql(turn.id)}>
                                  {turn.showSql ? 'Hide generated SQL' : 'Show generated SQL'}
                                </button>
                                {turn.showSql && (
                                  <div className="sql-reveal">
                                    <span className="sql-chip">{turn.result.sql}</span>
                                  </div>
                                )}
                              </>
                            )}
                          </div>

                          <div className="chart-card">
                            <div className="chart-toprow">
                              <span className="chart-label">Visualization</span>
                            </div>
                            <ChartPanel rows={turn.result.rows ?? []} chartConfig={turn.result.chart_config} />
                          </div>

                          <div className="table-card">
                            <div className="table-toprow">
                              <span className="table-label">Result — {turn.result.row_count} rows</span>
                            </div>
                            <DataTable rows={turn.result.rows ?? []} />
                          </div>

                          {!!turn.followUps?.length && (
                            <div className="followup-block">
                              <div className="followup-label">Suggested follow-up questions</div>
                              <div className="suggest-row followup-row">
                                {turn.followUps.map((question) => (
                                  <button
                                    key={`${turn.id}-${question}`}
                                    className="suggest-chip"
                                    type="button"
                                    onClick={() => void handleQuery(question)}
                                  >
                                    {question}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="input-bar panel">
              <input
                type="text"
                value={chatDraft}
                placeholder="Ask anything about your data..."
                onChange={(event) => setChatDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    sendDraftQuery();
                  }
                }}
              />
              <button className="send-btn" type="button" disabled={loading || !chatDraft.trim()} onClick={sendDraftQuery}>
                →
              </button>
            </div>
          </section>
        )}

        {view === 'workspace' && (
          <>
            <ClarifyDialog message={queryResult?.status === 'clarify' ? queryResult.message : undefined} />
            <ErrorCard message={error || (queryResult?.status === 'cannot_answer' ? queryResult.message : '')} />
            <ResultCard sql={queryResult?.sql} insight={queryResult?.insight} executionMs={queryResult?.execution_ms} />
            <ChartPanel rows={queryResult?.rows ?? []} chartConfig={queryResult?.chart_config} />
            <DataTable rows={queryResult?.rows ?? []} />
          </>
        )}
      </main>
    </div>
  );
}
