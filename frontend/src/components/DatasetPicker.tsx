import type { DatasetItem } from '../types';

type DatasetPickerProps = {
  datasets: DatasetItem[];
  selectedId: string;
  disabled?: boolean;
  onChange: (datasetId: string) => void;
};

export default function DatasetPicker({
  datasets,
  selectedId,
  disabled,
  onChange,
}: Readonly<DatasetPickerProps>) {
  if (datasets.length === 0) {
    return null;
  }

  return (
    <div className="card">
      <h3>Datasets</h3>
      <select
        value={selectedId}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        style={{ width: '100%', padding: '8px' }}
      >
        <option value="" disabled>
          Select a dataset
        </option>
        {datasets.map((dataset) => (
          <option key={dataset.id} value={dataset.id}>
            {dataset.name} ({dataset.row_count.toLocaleString()} rows)
          </option>
        ))}
      </select>
    </div>
  );
}