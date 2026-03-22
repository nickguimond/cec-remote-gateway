# Raspberry Pi: install, deploy, and run

## Requirements

- HDMI link that carries **CEC** (Pi ↔ TV)
- **`cec-utils`** (Debian/Ubuntu package that provides **`cec-client`**)
- **Node.js** and **npm**

## System packages

On the Pi:

```bash
sudo apt-get update
sudo apt-get install -y cec-utils
sudo apt install -y nodejs npm
```

Reboot after hardware or HDMI changes if **`/dev/cec0`** does not appear.

## Copy the project to the Pi

Adjust user, host, and remote path to match your machine:

```bash
rsync -av --delete ./ gui@kintaro.local:~/cec-remote-gateway/
```

## Run the server

From the project directory on the Pi:

```bash
npm install
npm start
```

The app listens on **port 8080** (HTTP + WebSocket). Only one process should use **`cec-client`** on **`/dev/cec0`** at a time; starting a second one (for example `echo … | cec-client -s`) causes **ioctl busy (errno 16)**.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `CEC_VERBOSE=1` | Extra libCEC logging in the server terminal |
| `CEC_ANY_USERCODE=1` | Accept remote user-control codes outside the default map (Samsung and others sometimes differ) |
| `CEC_LOG_LEVEL` | libCEC `-d` value; default **`8`** (traffic lines). Lower values often hide **`TRAFFIC`** lines and break key detection |
| `CEC_STANDBY_LOGICAL_ADDRESS` | Logical address for **`standby`** (default **`0`**) |

## npm scripts

| Script | What it does |
| --- | --- |
| `npm test` | Runs unit tests |
| `npm run active` | `POST` active-source (`as`) |
| `npm run inactive` | `POST` inactive source (`is`) |
| `npm run inactiveStandby` | `is` then **`standby`** (with a short delay) |

These call **`http://localhost:8080/cec/command`** and need **`curl`**. Allowed JSON body: `{"command":"as"}`, `{"command":"is"}`, or `{"command":"standby"}`.

Use **`npm run active`** (or the same **`POST`**) from **cron** or **systemd timers** when you want the TV on that input at a fixed time. Scheduling itself is outside this repo; the gateway only exposes the CEC side.

## Chromium (fullscreen UI)

The supported launch line is **`npm run startChrome`**, which uses a dedicated profile under **`~/.local/share/chromium-cec`** so this session stays separate from normal browsing and avoids the “restore pages?” prompt after unclean exits.

```bash
npm run startChrome
```

Stop the browser with **`npm run stopChrome`** (or your window manager’s usual kill shortcut).

**Notes**

- **`DISPLAY=:0`** is set in the script for a typical Pi desktop session.
- Terminal lines about **GL**, **VSync**, or **GCM (DEPRECATED_ENDPOINT)** come from Chromium, not this app.
- If the Pi logs a lot of graphics noise, you can add **`--disable-gpu`** before the URL in **`package.json`**’s **`startChrome`** script (scrolling may feel less smooth).

Point Chromium at your own app by changing the URL in **`startChrome`** (or proxying your app behind the same origin if you rely on WebSocket from this server).
