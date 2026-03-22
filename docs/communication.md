# How CEC → browser communication works

**cec-remote-gateway** runs a small **Node.js** process on the Pi that (1) serves the tester page over
HTTP, (2) keeps a **WebSocket** open to the browser, and (3) reads **libCEC**
output from a **single long-lived** **`cec-client`** (stdin is used to forward
whitelisted commands such as `as` / `is` via `POST /cec/command`, so a second
`cec-client` is never needed). When you press buttons on the TV remote, those
actions travel over the **HDMI CEC** wire; the kernel exposes that as
**`/dev/cec0`**, which `cec-client` turns into text lines. The server parses
those lines into logical key names and **broadcasts JSON** to every connected
browser tab.

```mermaid
flowchart TB
  subgraph physical["Physical path"]
    Remote[TV remote]
    TV[TV with HDMI-CEC]
    Cable[HDMI cable CEC pin]
    Pi[Raspberry Pi]
    Remote --> TV
    TV <-->|CEC frames| Cable
    Cable <--> Pi
  end

  subgraph pi["On the Pi"]
    Dev["/dev/cec0"]
    Cec["cec-client subprocess\nlibCEC"]
    Node["server.mjs\nHTTP + WebSocket :8080"]
    Parse["Parse stdout\nTRAFFIC 44:xx or key pressed"]
    Dev <--> Cec
    Cec -->|line-delimited stdout| Parse
    Parse --> Node
  end

  subgraph browser["Browser"]
    Page["index.html"]
    WS["WebSocket client"]
    UI["Highlights + log + coverage"]
    Page --> WS
    WS --> UI
  end

  Pi --> Dev
  Node -->|GET / index.html| Page
  Node -->|JSON key ts| WS
```

**Message shape over WebSocket:** `{ "key": "up", "ts": 1730000000000 }` — one
object per recognized remote action, broadcast to every connected tab.

**Why two parser paths:** At high libCEC log levels you see raw `TRAFFIC` lines
like `04:44:01` (user control pressed). At lower levels you may instead see
human-readable `key pressed: …` lines. The server understands both when they
appear. **`cec-client` defaults to `-d 8`** so traffic-style lines are usually
emitted; a lower `CEC_LOG_LEVEL` often hides them and remote keys stop
registering.

## See also

- [raspberry-pi.md](raspberry-pi.md) — install, deploy, run, Chromium, scheduled CEC calls
- [troubleshooting.md](troubleshooting.md) — common issues
