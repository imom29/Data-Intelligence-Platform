import type { DatasetItem, QueryResponse, UploadResponse } from '../types';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000';

export async function uploadCsv(file: File): Promise<UploadResponse> {
  const form = new FormData();
  form.append('file', file);

  const response = await fetch(`${API_BASE}/api/upload`, {
    method: 'POST',
    body: form,
  });

  if (!response.ok) {
    throw new Error((await response.json()).detail ?? 'Upload failed');
  }

  return response.json();
}

export async function listDatasets(): Promise<DatasetItem[]> {
  const response = await fetch(`${API_BASE}/api/datasets`);
  if (!response.ok) {
    throw new Error('Could not fetch datasets');
  }

  return response.json();
}

export async function runQuery(datasetId: string, query: string): Promise<QueryResponse> {
  const response = await fetch(`${API_BASE}/api/query`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dataset_id: datasetId, query }),
  });

  if (!response.ok) {
    throw new Error((await response.json()).detail ?? 'Query failed');
  }

  return response.json();
}
