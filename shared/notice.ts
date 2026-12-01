import { z } from "zod";

/** The data that a notification from the plugin carries, so a tap on it opens the tab. */
export const noticeDataSchema = z.object({
  serverId: z.string().min(1),
  workspaceId: z.string().min(1),
  terminalId: z.string().min(1),
});
export type NoticeData = z.infer<typeof noticeDataSchema>;
