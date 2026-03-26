type ClarifyDialogProps = {
  message?: string;
};

export default function ClarifyDialog({ message }: Readonly<ClarifyDialogProps>) {
  if (!message) {
    return null;
  }

  return (
    <div className="card warn">
      <h3>Need clarification</h3>
      <p>{message}</p>
    </div>
  );
}
