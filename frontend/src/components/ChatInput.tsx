import { useState } from 'react';

type ChatInputProps = {
  disabled?: boolean;
  onSubmit: (query: string) => void;
};

export default function ChatInput({ disabled, onSubmit }: Readonly<ChatInputProps>) {
  const [query, setQuery] = useState('');

  return (
    <div className="card">
      <h3>Ask a question</h3>
      <div className="row">
        <input
          type="text"
          value={query}
          placeholder="Show total revenue by region for Q1 2025"
          onChange={(event) => setQuery(event.target.value)}
          disabled={disabled}
        />
        <button
          disabled={disabled || !query.trim()}
          onClick={() => {
            onSubmit(query.trim());
            setQuery('');
          }}
        >
          Run
        </button>
      </div>
    </div>
  );
}
