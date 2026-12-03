import Link from "next/link";

export default function RetailNotFound() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-2xl font-bold tracking-tight">Not found</h1>
      <p className="text-navy-500 mt-2 text-sm">
        That retail record does not exist, or it was removed.
      </p>
      <Link
        href="/retail"
        className="text-accent-600 mt-6 inline-block font-medium"
      >
        Back to the retail dashboard
      </Link>
    </div>
  );
}
