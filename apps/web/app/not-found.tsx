import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto max-w-lg">
      <section className="card space-y-4">
        <h1 className="text-3xl font-black">Page not found</h1>
        <p className="text-ink/65">
          The requested FolkTuk page does not exist or is no longer available.
        </p>
        <Link className="button-primary" href="/">
          Return to the feed
        </Link>
      </section>
    </main>
  );
}
