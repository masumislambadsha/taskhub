/** What an API key may be allowed to do. */
export const API_SCOPES = ["tasks:read", "tasks:write", "submissions:read", "submissions:review"] as const;
export type ApiScope = (typeof API_SCOPES)[number];

/** The events a webhook can ask for. `task.completed` is sent once, when every slot of a task is taken and every submission on it has been decided. */
export const WEBHOOK_EVENTS = ["submission.created", "submission.approved", "submission.rejected", "task.completed"] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];
