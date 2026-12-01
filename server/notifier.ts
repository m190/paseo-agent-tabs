import type { PluginNotificationSendInput, PluginNotificationSendResult } from "@getpaseo/plugin/server";
import { errorMessage } from "../shared/async";
import type { NoticeData } from "../shared/notice";
import type { WaitingTab } from "./tab-source";

// Paseo notifies about the states that its hooks report. A Claude Code dialog (a permission request, a
// question) and a Codex "Action Required" title show only on the screen, so the plugin notifies about them.
//
// The plugin cannot see which tab the user looks at. So it waits a short time: a dialog that the user
// answers at once gets no notification.

const POLL_MS = 5_000;
export const GRACE_MS = 10_000;

export type SendNotice = (input: PluginNotificationSendInput) => Promise<PluginNotificationSendResult>;

export interface WaitingSource {
  waitingOnScreen(): Promise<{ serverId: string; waiting: WaitingTab[] } | null>;
}

const AGENT_LABELS: Readonly<Record<string, string>> = { claude: "Claude Code", codex: "Codex" };

export function notice(serverId: string, { group, tab }: WaitingTab): PluginNotificationSendInput {
  const agent = AGENT_LABELS[tab.agent] ?? tab.agent.charAt(0).toUpperCase() + tab.agent.slice(1);
  const place = [group.projectName, group.workspaceName].filter(Boolean).join(" · ");
  const data: NoticeData = { serverId, workspaceId: tab.workspaceId, terminalId: tab.id };
  return {
    title: `${agent} needs input`,
    body: `${tab.title} · ${place}`,
    // One notification for each wait: a new wait of the same tab has a new start time.
    key: `waiting:${tab.id}:${tab.statusSince}`,
    // When the app cannot run the plugin's tap handler, it opens the workspace.
    open: { type: "workspace", workspaceId: tab.workspaceId },
    data: { ...data },
  };
}

/** Sends one notification for each wait of a tab. One `tick` is one check. */
export class WaitingNotifier {
  /** Terminal id -> the start of the wait that was notified, or that waited already at the first check. */
  private handled = new Map<string, number>();
  private first = true;

  constructor(
    private readonly source: WaitingSource,
    private readonly send: SendNotice,
    private readonly now: () => number = Date.now,
  ) {}

  async tick(): Promise<void> {
    const result = await this.source.waitingOnScreen();
    if (!result) return;
    const waiting = new Set(result.waiting.map(({ tab }) => tab.id));
    for (const id of this.handled.keys()) if (!waiting.has(id)) this.handled.delete(id);
    // A tab that waits already when the plugin starts (a daemon restart, a plugin update) is old news.
    if (this.first) {
      this.first = false;
      for (const { tab } of result.waiting) this.handled.set(tab.id, tab.statusSince);
      return;
    }
    for (const item of result.waiting) {
      const { tab } = item;
      if (this.handled.get(tab.id) === tab.statusSince || this.now() - tab.statusSince < GRACE_MS) continue;
      const sent = await this.send(notice(result.serverId, item)).catch((error: unknown) => {
        console.warn(`[agent-tabs] notification not sent: ${errorMessage(error)}`);
        return null;
      });
      // When Paseo limits the rate, the next check tries again. A failed send is not tried again.
      if (sent?.status !== "rate_limited") this.handled.set(tab.id, tab.statusSince);
    }
  }
}

/** Checks the tabs every few seconds. Returns the cleanup. */
export function startNotifier(source: WaitingSource, send: SendNotice): () => void {
  const notifier = new WaitingNotifier(source, send);
  let running = false;
  const check = () => {
    if (running) return;
    running = true;
    notifier
      .tick()
      .catch((error) => console.warn(`[agent-tabs] notification check failed: ${errorMessage(error)}`))
      .finally(() => {
        running = false;
      });
  };
  // The first check marks the tabs that wait already; it runs at once, so a later wait is not taken for one.
  const timer = setInterval(check, POLL_MS);
  check();
  return () => clearInterval(timer);
}
