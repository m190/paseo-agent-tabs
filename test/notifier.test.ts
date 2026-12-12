import assert from "node:assert/strict";
import { test } from "node:test";
import type { PluginNotificationSendInput, PluginNotificationSendResult } from "@getpaseo/plugin/server";
import { GRACE_MS, notice, WaitingNotifier } from "../server/notifier";
import type { WaitingTab } from "../server/tab-source";
import { noticeDataSchema } from "../shared/notice";
import type { Tab, TabGroup } from "../shared/tabs";

const group: TabGroup = { workspaceId: "w1", projectName: "shop", colorKey: "shop", workspaceName: null, tabs: [] };

function waiting(id: string, statusSince: number, agent = "claude"): WaitingTab {
  const tab: Tab = { id, kind: "terminal", workspaceId: "w1", title: "Run tests", agent, status: "blocked", detail: null, statusSince };
  return { group, tab };
}

function setup() {
  let now = 100_000;
  let tabs: WaitingTab[] | null = [];
  const sent: PluginNotificationSendInput[] = [];
  let answer: PluginNotificationSendResult["status"] = "sent";
  const notifier = new WaitingNotifier(
    { waitingOnScreen: async () => (tabs ? { serverId: "srv_a", waiting: tabs } : null) },
    async (input) => {
      sent.push(input);
      if (answer === "sent") return { status: "sent", notificationId: String(sent.length) };
      return answer === "suppressed" ? { status: "suppressed", reason: "focused" } : { status: answer };
    },
    () => now,
  );
  return {
    notifier,
    sent,
    setTabs: (next: WaitingTab[] | null) => (tabs = next),
    advance: (ms: number) => (now += ms),
    now: () => now,
    answer: (status: PluginNotificationSendResult["status"]) => (answer = status),
  };
}

test("a tab that waits at the first check gets no notification", async () => {
  const t = setup();
  t.setTabs([waiting("t1", 0)]);
  await t.notifier.tick();
  t.advance(60_000);
  await t.notifier.tick();
  assert.equal(t.sent.length, 0);
});

test("a new wait is notified once, after the grace time", async () => {
  const t = setup();
  await t.notifier.tick();
  t.setTabs([waiting("t1", t.now())]);
  t.advance(GRACE_MS - 1);
  await t.notifier.tick();
  assert.equal(t.sent.length, 0, "the user can still answer it");
  t.advance(1);
  await t.notifier.tick();
  t.advance(5_000);
  await t.notifier.tick();
  assert.equal(t.sent.length, 1);
  assert.equal(t.sent[0]?.title, "Claude Code needs input");
  assert.equal(t.sent[0]?.body, "Run tests · shop");
});

test("the next wait of the same tab is notified again", async () => {
  const t = setup();
  await t.notifier.tick();
  t.setTabs([waiting("t1", t.now())]);
  t.advance(GRACE_MS);
  await t.notifier.tick();
  t.setTabs([]);
  t.advance(5_000);
  await t.notifier.tick();
  t.setTabs([waiting("t1", t.now())]);
  t.advance(GRACE_MS);
  await t.notifier.tick();
  assert.equal(t.sent.length, 2);
  assert.notEqual(t.sent[0]?.key, t.sent[1]?.key);
});

test("a rate-limited notification is tried again; an unreadable daemon changes nothing", async () => {
  const t = setup();
  await t.notifier.tick();
  t.setTabs([waiting("t1", t.now())]);
  t.advance(GRACE_MS);
  t.answer("rate_limited");
  await t.notifier.tick();
  t.setTabs(null);
  await t.notifier.tick();
  t.setTabs([waiting("t1", t.now() - GRACE_MS)]);
  t.answer("sent");
  await t.notifier.tick();
  assert.equal(t.sent.length, 2);
  await t.notifier.tick();
  assert.equal(t.sent.length, 2);
});

test("the notification opens the tab, or the workspace without the plugin", () => {
  const input = notice("srv_a", { group: { ...group, workspaceName: "fix-login" }, tab: waiting("t9", 5, "codex").tab });
  assert.equal(input.title, "Codex needs input");
  assert.equal(input.body, "Run tests · shop · fix-login");
  assert.deepEqual(input.open, { type: "workspace", workspaceId: "w1" });
  assert.deepEqual(noticeDataSchema.parse(input.data), { serverId: "srv_a", workspaceId: "w1", terminalId: "t9" });
});
