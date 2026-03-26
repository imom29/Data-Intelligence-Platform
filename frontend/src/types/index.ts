export type SchemaColumn = { name: string; type: string };

export type UploadResponse = {
  dataset_id: string;
  dataset_name: string;
  row_count: number;
  schema: SchemaColumn[];
  sample_rows: Record<string, unknown>[];
};

export type QueryResponse = {
  query_id: string;
  status?: 'success' | 'clarify' | 'cannot_answer';
  sql?: string;
  insight?: string;
  rows: Record<string, unknown>[];
  row_count: number;
  chart_config?: {
    type: string;
    x?: string;
    y?: string;
  };
  execution_ms?: number;
  message?: string;
};

export type DatasetItem = {
  id: string;
  name: string;
  original_filename: string;
  row_count: number;
  schema_json: SchemaColumn[];
  created_at: string;
};
