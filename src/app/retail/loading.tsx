export default function RetailLoading() {
  return (
    <div
      className="mx-auto max-w-6xl animate-pulse space-y-4"
      aria-busy="true"
      aria-label="Loading"
    >
      <div className="h-8 w-48 rounded bg-mist-200" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="h-24 rounded-xl bg-mist-200" />
        <div className="h-24 rounded-xl bg-mist-200" />
        <div className="h-24 rounded-xl bg-mist-200" />
        <div className="h-24 rounded-xl bg-mist-200" />
      </div>
    </div>
  );
}
