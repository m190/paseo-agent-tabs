# Agent Tabs for Paseo

[![CI](https://github.com/m190/paseo-agent-tabs/actions/workflows/ci.yml/badge.svg)](https://github.com/m190/paseo-agent-tabs/actions/workflows/ci.yml)

![Agent Tabs in the Paseo sidebar](assets/sidebar.png)

A [Paseo](https://paseo.sh) plugin that shows which Claude Code or Codex tab needs you, on every Paseo host, on desktop and on the phone.

Paseo's own lists show Paseo agents. Many people run Claude Code and Codex in plain terminal tabs instead. Agent Tabs lists those tabs, one row per tab, with a state symbol in the style of [herdr](https://github.com/herdrdev/herdr):

| Symbol | State |
| --- | --- |
| `×` | blocked: a question, a permission dialog, or Codex "Action Required" |
| `◐` | working. A Claude Code row also shows its running background shells and monitors, for example "2 shells, 1 monitor", in every state |
| `✓` | done, and you did not look at the tab yet |
| `○` | idle |
| `›` | a plain terminal, with no agent in it |

Exact states come from Paseo's agent hooks. An agent without hooks shows working while its title or screen shows work, and idle otherwise.

It shows in the left sidebar, on an "Agents" board screen, in a right-side panel, and behind a header button in every workspace. In Paseo 0.16 and later, it can also replace the workspace list of the sidebar: select "Agents" in Settings → Sidebar → Sidebar view (a setting for each device). You can open a tab, start a new one from a Paseo terminal profile, or close one. In the "By project" sort, a click on a project name folds it: the project then shows its state counts and only its blocked and done tabs. The display menu folds or unfolds all projects. In Paseo 0.18 and later, it also sends a notification when Claude Code or Codex waits for you and Paseo does not know it (see [Notifications](#notifications)). See [OVERVIEW.md](OVERVIEW.md) for a short tour.

![The agents board](assets/board.png)

![Agent Tabs on the phone](assets/phone.png)

The screenshots use demo projects and scripted agent screens.

## Install

```sh
paseo plugin add git:m190/paseo-agent-tabs
```

The plugin needs no `npm install`: Paseo builds it, and React, React Native and the Paseo packages come from the host.

Plugins must be on in `~/.paseo/config.json`: `"pluginsEnabled": true` at the top level. Then run `paseo daemon reload`.

With several hosts, install the plugin on each host. Every host then shows the tabs of all hosts in one list.

### Codex

Codex 0.167 and later runs its sessions in a shared `codex app-server` process by default. Its hooks then do not reach Paseo, and the plugin falls back to the Codex title and screen. Start Codex with `codex --no-daemon` in your Paseo terminal profile to get exact states.

## What it reads

- Terminal screens: every 2 seconds while an app shows the list, and every 5 seconds for the notifications, the plugin server reads the last 120 rows of each Claude Code and Codex terminal. It looks at the bottom lines for background shells and monitors, dialogs and Codex's working line. While the board is open, it also reads the last lines of every terminal for the previews, every 3 seconds, unless the previews are off.
- Paseo's lists: terminals, agents, workspaces and projects from the daemon of each host.
- The app's lists of terminals and agents (Paseo 0.16 and later), to open a tab with the app's own function.
- The app's script bundle (web and desktop): the plugin finds the app's navigation function and workspace layout store in it. On iOS and Android it reads the app's saved layout and current route.

All of this stays between your Paseo daemons and your Paseo app. The plugin sends nothing to other services. A notification (agent, tab title, project) goes the same way as Paseo's own notifications, so a push notification to a phone goes through Paseo's push service.

## Notifications

Paseo sends its own notification when its hooks report that a terminal needs input or finished. A Claude Code permission dialog or question, and a Codex "Action Required" title, show only on the screen, so Paseo does not notify about them. The plugin does (Paseo 0.18 and later):

- The plugin server checks the tabs every 5 seconds, also when no app is open.
- A tab that has waited for 10 seconds gets one notification: "Claude Code needs input", with the tab title and the project. The plugin cannot see which tab you look at, so a dialog that you answer at once gets no notification.
- A tap on the notification opens the tab. If the plugin cannot open it, the app opens the project.
- Tabs that wait already when the plugin starts get no notification.

Paseo decides where the notification goes, as for its own notifications: to the app that you use now, else as a push notification to your phone. To turn it off on a device, use the plugin events setting in Paseo's notification settings.

## How the states work

Terminal states come from Paseo's terminal agent hooks (`daemon.enableTerminalAgentHooks`). Claude Code shows blocked while its screen shows a question or a permission dialog, because its hooks still report working then. Agents without hooks, such as Codex, show working while their title has a spinner or their screen shows "Working (…)", and idle otherwise. They cannot show done.

The agent of a terminal comes from its Paseo terminal profile. A terminal with its own name, for example from `paseo terminal create --name`, counts as Claude Code while its title starts with Claude Code's `✳` or its spinner.

## Known limits

- With the default sidebar view, Paseo's own project list stays visible, and a plugin cannot filter it. In Paseo 0.16 and later, the "Agents" sidebar view replaces that list.
- The app refreshes its terminal list of a project only while it shows that project. So a link to a tab that is new to the app can show the old tab first. The plugin looks again after 1 and 2.5 seconds, and sends the link again if the app does not show the tab. When the app shows the tab, the plugin stops. The repeats also stop when you open another tab or close the tab. On web and desktop, they also stop when you click, press a key, or go back.
- On a phone, a tab that you select in the app's tab bar less than 1 second after you open a row goes back to that row. For a row that is new to the app, this time can be 2.5 seconds.
- On a phone, the app does not save its open sheets. While a sheet shows a tab, the highlight stays on the tab under the sheet.

## Compatibility

Tested with Paseo 0.15.x, 0.16.0 and 0.18.2 on macOS, Linux (Raspberry Pi), the web app, the desktop app, and the Android app. The manifest accepts Paseo 0.15.0 and later. The sidebar view needs Paseo 0.16.0 or later, and the notifications need Paseo 0.18.0 or later.

The public plugin API does not give everything this plugin needs yet. So it uses some Paseo internals, and a new Paseo version can break it:

- The terminal title and the agent activity come from Paseo's internal daemon client (`server/host-daemon.ts`). Its types are copied into that file, because Paseo cannot resolve the client package when it builds a plugin from Git.
- In Paseo 0.16 and later, a tab opens through the plugin API (`client/app/opener.tsx`). The other ways are for an older app, for a tab that the app's lists do not have, and for an agent tab while no view with a function for agents is on screen: on web and desktop the app's own navigation function, which the plugin finds in the app bundle (`client/navigation.ts`), and on native apps a `paseo://` link.
- The highlighted row follows the tab that the app shows (`client/app/`). On web and desktop, the plugin reads the app's workspace layout store, which it finds in the app bundle. On native apps, it reads the app's saved copy of that store and the app's current route. When these reads fail, the highlight is the last row you opened.

## Development

```sh
npm ci
npm run typecheck
npm test
paseo plugin add ./            # install from this directory
paseo plugin reload agent-tabs # after a change
```

The status rules are in `server/status.ts`, as pure functions with tests in `test/status.test.ts`.

## License

[MIT](LICENSE)
