// Public by design: it only lets a browser send feedback to our Sentry project. Empty hides feedback.
export const SENTRY_DSN: string = "";

export type Kind = "general" | "paper_data" | "problem";

export interface Feedback {
  kind: Kind;
  message: string;
  paperId: string;
  // The path only: the search sits after the "#" and is sent only as `search`.
  page: string;
  email: string;
  search: string;
}

// Sentry refuses longer messages.
export const MAX_MESSAGE = 4096;
const SEND_MS = 10_000;

/** Resolve true only once Sentry accepted the feedback. Never retries. */
export async function sendFeedback(feedback: Feedback): Promise<boolean> {
  // Loaded with the first feedback, so pages without it stay as small as before.
  const { BrowserClient, Scope, captureFeedback, makeFetchTransport } = await import("@sentry/browser");
  let answer!: (accepted: boolean) => void;
  const accepted = new Promise<boolean>((resolve) => (answer = resolve));
  // No integrations: no error capture, tracing, replay, sessions, breadcrumbs, page address or browser details.
  const client = new BrowserClient({
    dsn: SENTRY_DSN,
    integrations: [],
    stackParser: () => [],
    sendClientReports: false,
    transport: (options) => {
      const transport = makeFetchTransport(options);
      return {
        ...transport,
        send: (envelope) =>
          transport.send(envelope).then(
            (response) => {
              const status = response.statusCode ?? 0;
              answer(status >= 200 && status < 300);
              return response;
            },
            (error: unknown) => {
              answer(false);
              throw error;
            },
          ),
      };
    },
  });
  const scope = new Scope();
  scope.setClient(client);
  client.init();
  const tags: Record<string, string> = { kind: feedback.kind, page: feedback.page };
  if (feedback.paperId) tags.paper_id = feedback.paperId;
  if (feedback.search) scope.setContext("search", { text: feedback.search });
  captureFeedback(
    {
      message: feedback.message,
      url: location.origin + feedback.page,
      tags,
      ...(feedback.email && { email: feedback.email }),
    },
    {},
    scope,
  );
  const timeout = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), SEND_MS));
  try {
    return await Promise.race([accepted, timeout]);
  } finally {
    void client.close(0);
  }
}
