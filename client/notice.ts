import type { PluginNotificationOpenContext } from "@getpaseo/plugin/client";
import { noticeDataSchema } from "../shared/notice";
import type { Tab } from "../shared/tabs";
import { findTab } from "./active-tab";
import { openTab } from "./navigation";

/**
 * Opens the tab of a tapped notification from the plugin (see server/notifier.ts). Bad data throws, and
 * then the app opens the workspace of the notification.
 */
export function openNoticeTab({ event, navigation }: PluginNotificationOpenContext): void {
  const { serverId, workspaceId, terminalId } = noticeDataSchema.parse(event.data);
  // The plugin's row when this copy has the list; the open needs only the ids.
  const tab: Tab = findTab(serverId, { kind: "terminal", id: terminalId }) ?? {
    id: terminalId,
    kind: "terminal",
    workspaceId,
    title: "",
    agent: "shell",
    status: "unknown",
    detail: null,
    statusSince: Date.now(),
  };
  openTab(serverId, tab, navigation);
}
