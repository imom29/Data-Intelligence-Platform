type ChatHistoryItem = {
  id: string;
  query: string;
};

type ChatHistoryProps = {
  items: ChatHistoryItem[];
};

export default function ChatHistory({ items }: Readonly<ChatHistoryProps>) {
  return (
    <div className="card">
      <h3>Session History</h3>
      <ul>
        {items.length === 0 && <li className="muted">No queries yet.</li>}
        {items.map((item) => (
          <li key={item.id}>{item.query}</li>
        ))}
      </ul>
    </div>
  );
}
