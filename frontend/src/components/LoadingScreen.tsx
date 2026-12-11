export function LoadingScreen({ message }: { message: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-screen flex items-center justify-center bg-slate-50 text-sm font-medium text-slate-600"
    >
      {message}
    </div>
  );
}
