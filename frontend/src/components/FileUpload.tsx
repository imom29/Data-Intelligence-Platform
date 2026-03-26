type FileUploadProps = {
  onUpload: (file: File) => void;
  loading?: boolean;
};

export default function FileUpload({ onUpload, loading }: Readonly<FileUploadProps>) {
  return (
    <div className="card">
      <h3>Upload CSV</h3>
      <input
        type="file"
        accept=".csv"
        disabled={loading}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            onUpload(file);
          }
        }}
      />
      <p className="muted">Max file size: 50 MB</p>
    </div>
  );
}
