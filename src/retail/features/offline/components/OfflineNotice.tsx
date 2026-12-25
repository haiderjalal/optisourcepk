import { offlineHref } from "@/retail/features/offline/offlineRoutes";

interface OfflineNoticeProps {
  title: string;
  message?: string;
  action?: { href: string; label: string };
}

/** Full-page message for states with no shop data to show. */
export function OfflineNotice({ title, message, action }: OfflineNoticeProps) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-6 py-12 text-center">
      <h1 className="font-retail-heading text-2xl font-bold">{title}</h1>
      {message && (
        <p className="text-retail-muted-foreground text-sm leading-relaxed">
          {message}
        </p>
      )}
      {action && (
        <a
          href={
            action.href.startsWith("/") ? action.href : offlineHref(action.href)
          }
          className="bg-retail-primary text-retail-primary-foreground rounded-retail-xl inline-flex h-11 items-center px-5 text-sm font-semibold"
        >
          {action.label}
        </a>
      )}
    </main>
  );
}
