export const metadata = { title: "Offline | TaskHub" };

/** Shown by the service worker when a page cannot be reached. It has no account data, so it is safe to keep in the cache. */
export default function OfflinePage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-background px-6 text-center">
      <div className="max-w-sm space-y-3">
        <h1 className="font-headline text-2xl font-bold text-primary">You are offline</h1>
        <p className="text-primary/60 text-sm">
          TaskHub needs a connection to show your tasks and balance. For your safety, money information is never kept on the device. Reconnect and try again.
        </p>
      </div>
    </main>
  );
}
