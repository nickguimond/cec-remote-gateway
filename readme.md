# cec-remote-gateway

**cec-remote-gateway** is a small bridge for a **Raspberry Pi (or similar) wired to a TV over HDMI-CEC**. It helps you run a **fullscreen web app on the TV** and, on a **schedule you define** (for example **cron** or **systemd timers**), call into the TV so it **powers on or switches to the Pi’s input** in time for that app. While the app is showing, the **TV remote** is turned into **simple navigation events** in the browser (directions, select, back), so you can build **calendar-style**, **todo / wallboard**, or **dashboard** experiences **without a keyboard**.

Technically, one **Node** process keeps a single **`cec-client`** on **`/dev/cec0`**, serves pages on **HTTP**, streams remote keys over **WebSocket**, and accepts a few **whitelisted CEC commands** over **`POST /cec/command`**. Your web UI can be the bundled tester or your own app once you wire it to the same WebSocket protocol.

```mermaid
flowchart TB
  subgraph tv["TV"]
    Remote[TV remote]
    CecTv[HDMI-CEC]
    Remote --> CecTv
  end

  CecTv <-->|CEC wire| Pi[Raspberry Pi]

  subgraph gateway["cec-remote-gateway (one Node process)"]
    Dev["/dev/cec0"]
    Client[cec-client]
    Server["HTTP + WebSocket :8080"]
    Dev <--> Client
    Client <-->|stdout keys, stdin commands| Server
  end

  Pi --- Dev

  Browser[Fullscreen web app] <-->|pages, JSON keys| Server
  Jobs[cron / systemd / scripts] -.->|POST /cec/command| Server
```

## Documentation

| Doc | Contents |
| --- | --- |
| [docs/communication.md](docs/communication.md) | How HDMI-CEC reaches the browser (pipes, WebSocket messages) |
| [docs/raspberry-pi.md](docs/raspberry-pi.md) | Pi packages, deploy, **`npm start`**, env vars, helper scripts, Chromium |
| [docs/troubleshooting.md](docs/troubleshooting.md) | Common failures and CEC debugging |

## Quick start (on the Pi)

```bash
npm install && npm start
```

See [docs/raspberry-pi.md](docs/raspberry-pi.md) for system dependencies, copying the repo, **`startChrome`**, and scheduled **`active`** / **`standby`** calls.
