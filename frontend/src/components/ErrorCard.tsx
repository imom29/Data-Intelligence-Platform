type ErrorCardProps = {
  message?: string;
};

export default function ErrorCard({ message }: Readonly<ErrorCardProps>) {
  if (!message) {
    return null;
  }

  return (
    <div className="card error">
      <h3>Error</h3>
      <p>{message}</p>
    </div>
  );
}
