import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

type ChartPanelProps = {
  rows: Record<string, unknown>[];
  chartConfig?: {
    type: string;
    x?: string;
    y?: string;
  };
};

export default function ChartPanel({ rows, chartConfig }: Readonly<ChartPanelProps>) {
  if (!chartConfig || rows.length <= 1) {
    return null;
  }

  if (chartConfig.type === 'bar' && chartConfig.x && chartConfig.y) {
    return (
      <div className="card chart">
        <h3>Chart</h3>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={rows}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey={chartConfig.x} />
            <YAxis />
            <Tooltip />
            <Bar dataKey={chartConfig.y} fill="#2563eb" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (chartConfig.type === 'line' && chartConfig.x && chartConfig.y) {
    return (
      <div className="card chart">
        <h3>Chart</h3>
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={rows}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey={chartConfig.x} />
            <YAxis />
            <Tooltip />
            <Line dataKey={chartConfig.y} stroke="#16a34a" />
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (chartConfig.type === 'pie' && chartConfig.x && chartConfig.y) {
    return (
      <div className="card chart">
        <h3>Chart</h3>
        <ResponsiveContainer width="100%" height={280}>
          <PieChart>
            <Pie data={rows} dataKey={chartConfig.y} nameKey={chartConfig.x} fill="#7c3aed" label />
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return null;
}
