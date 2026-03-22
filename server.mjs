import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocket, WebSocketServer } from "ws";
import {
  parseAllowedCecCommand,
  toCecStdinLine,
} from "./lib/allowed-cec-command.mjs";

const moduleDir = dirname(fileURLToPath(import.meta.url));
const WS_PORT = 8080;
const cecVerbose = process.env.CEC_VERBOSE === "1";
const cecAnyUsercode = process.env.CEC_ANY_USERCODE === "1";
const cecStandbyLogicalAddress = process.env.CEC_STANDBY_LOGICAL_ADDRESS ?? "0";
/** libCEC omits >> / << traffic lines at low -d values; parser needs those or "key pressed" text. */
const cecLogLevel = process.env.CEC_LOG_LEVEL ?? "8";
const cecUserControlToKey = {
  "00": "select",
  "01": "up",
  "02": "down",
  "03": "left",
  "04": "right",
  "0d": "back",
};
const htmlPath = join(moduleDir, "index.html");
const html = readFileSync(htmlPath, "utf8");
const clientModulePath = join(
  moduleDir,
  "client",
  "cec-remote-gateway-client.mjs",
);
const clientModuleSource = readFileSync(clientModulePath, "utf8");

const cecSession = {
  childProcess: null,
};

const readJsonBody = (incoming) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    incoming.on("data", (chunk) => {
      chunks.push(chunk);
    });
    incoming.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw.trim().length === 0 ? {} : JSON.parse(raw));
      } catch (parseError) {
        reject(parseError);
      }
    });
    incoming.on("error", (error) => {
      reject(error);
    });
  });

const sendJson = (response, statusCode, payload) => {
  const body = JSON.stringify(payload);
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
  });
  response.end(body);
};

const sendCecCommand = (command) => {
  const parsed = parseAllowedCecCommand(command);
  if (parsed === null) {
    return {
      ok: false,
      statusCode: 400,
      body: {
        error: "invalid_command",
        detail: "allowed: as, is, standby",
      },
    };
  }
  const { childProcess } = cecSession;
  const stdin = childProcess?.stdin;
  if (
    childProcess === null ||
    stdin === null ||
    stdin.destroyed ||
    !stdin.writable
  ) {
    return {
      ok: false,
      statusCode: 503,
      body: {
        error: "cec_unavailable",
        detail: "cec-client not ready or restarting",
      },
    };
  }
  const stdinPayload = toCecStdinLine(parsed, {
    standbyLogicalAddress: cecStandbyLogicalAddress,
  });
  const line = `${stdinPayload}\n`;
  const wrote = stdin.write(line);
  if (!wrote) {
    return {
      ok: false,
      statusCode: 503,
      body: { error: "cec_stdin_backpressure", detail: "retry shortly" },
    };
  }
  return {
    ok: true,
    statusCode: 200,
    body: { ok: true, command: parsed },
  };
};

const handleCecCommandRequest = async (incoming, response) => {
  if (incoming.method !== "POST") {
    sendJson(response, 405, { error: "method_not_allowed" });
    return;
  }
  try {
    const body = await readJsonBody(incoming);
    const result = sendCecCommand(body.command);
    sendJson(response, result.statusCode, result.body);
  } catch {
    sendJson(response, 400, { error: "invalid_json" });
  }
};

const server = createServer((incoming, response) => {
  if (String(incoming.headers.upgrade ?? "").toLowerCase() === "websocket") {
    return;
  }
  const requestPath = (incoming.url ?? "/").split("?")[0] ?? "/";
  if (requestPath === "/cec/command") {
    void handleCecCommandRequest(incoming, response);
    return;
  }
  if (requestPath === "/" || requestPath === "/index.html") {
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(html);
    return;
  }
  if (requestPath === "/client/cec-remote-gateway-client.mjs") {
    response.writeHead(200, {
      "content-type": "application/javascript; charset=utf-8",
      "content-length": Buffer.byteLength(clientModuleSource),
    });
    response.end(clientModuleSource);
    return;
  }
  response.writeHead(404);
  response.end("Not found");
});

const webSocketServer = new WebSocketServer({ server });

webSocketServer.on("connection", (socket) => {
  console.log(`Client connected (${webSocketServer.clients.size} total)`);
  socket.on("close", () => {
    console.log(`Client disconnected (${webSocketServer.clients.size} total)`);
  });
  socket.on("error", (error) => {
    console.error("WS error:", error);
  });
});

const broadcast = (key) => {
  const message = JSON.stringify({ key, ts: Date.now() });
  for (const client of webSocketServer.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  }
};

const parseKeyFromCecLine = (line) => {
  if (line.includes("key pressed")) {
    if (!cecAnyUsercode && !line.includes("(0)")) {
      return null;
    }
    const keyPressedMatch = line.match(/key pressed:\s*(\w+)/i);
    return keyPressedMatch ? keyPressedMatch[1].toLowerCase() : null;
  }
  const trafficMatch = line.match(
    /(?:>>|<<)\s+([0-9a-f]{2}):44:([0-9a-f]{2})/i,
  );
  if (!trafficMatch) {
    return null;
  }
  const [, destinationHex, codeHexRaw] = trafficMatch;
  if (!cecAnyUsercode && destinationHex.toLowerCase() !== "04") {
    return null;
  }
  const codeHex = codeHexRaw.toLowerCase();
  return cecUserControlToKey[codeHex] ?? `code_${codeHex}`;
};

const startCEC = () => {
  console.log("Starting cec-client...");
  if (cecVerbose) {
    console.log("CEC_VERBOSE=1: logging every cec-client stdout line as [cec]");
  } else {
    console.log(
      "Tip: CEC_VERBOSE=1 logs all cec-client output; CEC_ANY_USERCODE=1 if keys are not user (0); default CEC_LOG_LEVEL=8 (lower may hide keys)",
    );
  }

  const cecArgs = ["-d", cecLogLevel, "-t", "p"];
  console.log(`Using cec-client args: ${cecArgs.join(" ")}`);

  const childProcess = spawn("cec-client", cecArgs, {
    stdio: ["pipe", "pipe", "inherit"],
  });

  cecSession.childProcess = childProcess;

  const lineReader = createInterface({
    input: childProcess.stdout,
  });

  lineReader.on("line", (line) => {
    const trimmed = line.trimEnd();
    if (trimmed.length === 0) {
      return;
    }
    if (cecVerbose) {
      console.log(`[cec] ${trimmed}`);
    }
    const key = parseKeyFromCecLine(trimmed);
    if (key !== null) {
      console.log(`Key: ${key}`);
      broadcast(key);
      return;
    }
    if (trimmed.includes("key pressed") && !cecVerbose) {
      console.log(
        `[cec] key line not parsed (try CEC_ANY_USERCODE=1 or CEC_VERBOSE=1): ${trimmed}`,
      );
    }
  });

  childProcess.on("close", () => {
    cecSession.childProcess = null;
    lineReader.close();
    console.warn("cec-client exited, restarting in 3s...");
    setTimeout(() => {
      startCEC();
    }, 3000);
  });
};

server.listen(WS_PORT, () => {
  console.log(`Server running on http://localhost:${WS_PORT}`);
  console.log(
    'CEC control: POST /cec/command JSON {"command":"as"|"is"|"standby"}',
  );
  startCEC();
});
