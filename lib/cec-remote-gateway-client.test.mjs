import assert from "node:assert/strict";
import test from "node:test";
import {
  buildRemoteKeyWebSocketUrl,
  dispatchRemoteKey,
  normalizeRemoteKeyForHandlerLookup,
  parseRemoteKeyMessage,
  resolveRemoteKeyWebSocketUrl,
} from "../client/cec-remote-gateway-client.mjs";

test("parseRemoteKeyMessage accepts valid JSON with key and finite ts", () => {
  assert.deepEqual(parseRemoteKeyMessage('{"key":"up","ts":1730000000000}'), {
    key: "up",
    ts: 1730000000000,
  });
});

test("parseRemoteKeyMessage returns null for invalid JSON", () => {
  assert.equal(parseRemoteKeyMessage("{"), null);
});

test("parseRemoteKeyMessage returns null for non-string rawData", () => {
  assert.equal(parseRemoteKeyMessage(null), null);
  assert.equal(parseRemoteKeyMessage(1), null);
});

test("parseRemoteKeyMessage returns null for wrong shape", () => {
  assert.equal(parseRemoteKeyMessage("{}"), null);
  assert.equal(parseRemoteKeyMessage('{"key":"","ts":1}'), null);
  assert.equal(parseRemoteKeyMessage('{"key":"up"}'), null);
  assert.equal(parseRemoteKeyMessage('{"key":"up","ts":null}'), null);
  assert.equal(parseRemoteKeyMessage('{"key":"up","ts":NaN}'), null);
  assert.equal(parseRemoteKeyMessage('{"key":1,"ts":1}'), null);
  assert.equal(parseRemoteKeyMessage("[]"), null);
});

test("buildRemoteKeyWebSocketUrl uses ws for http and wss for https", () => {
  assert.equal(
    buildRemoteKeyWebSocketUrl({ protocol: "http:", host: "localhost:8080" }),
    "ws://localhost:8080",
  );
  assert.equal(
    buildRemoteKeyWebSocketUrl({
      protocol: "https:",
      host: "example.com",
    }),
    "wss://example.com",
  );
});

test("resolveRemoteKeyWebSocketUrl prefers explicit url over locationLike", () => {
  assert.equal(
    resolveRemoteKeyWebSocketUrl({
      url: "ws://custom:9000",
      locationLike: { protocol: "http:", host: "ignored:8080" },
    }),
    "ws://custom:9000",
  );
});

test("resolveRemoteKeyWebSocketUrl uses locationLike when url missing", () => {
  assert.equal(
    resolveRemoteKeyWebSocketUrl({
      locationLike: { protocol: "http:", host: "pi.local:8080" },
    }),
    "ws://pi.local:8080",
  );
});

test("resolveRemoteKeyWebSocketUrl throws without url, locationLike, or browser location", () => {
  assert.throws(
    () => {
      resolveRemoteKeyWebSocketUrl({});
    },
    { name: "TypeError" },
  );
});

test("normalizeRemoteKeyForHandlerLookup lowercases mapped keys preserves code_", () => {
  assert.equal(normalizeRemoteKeyForHandlerLookup("Left"), "left");
  assert.equal(normalizeRemoteKeyForHandlerLookup("code_0A"), "code_0A");
});

test("dispatchRemoteKey calls per-key handler and skips fallback", () => {
  const seen = [];
  const message = { key: "left", ts: 1 };
  dispatchRemoteKey({
    message,
    handlers: {
      left: () => {
        seen.push("specific");
      },
    },
    onRemoteKey: () => {
      seen.push("fallback");
    },
  });
  assert.deepEqual(seen, ["specific"]);
});

test("dispatchRemoteKey uses onRemoteKey when no per-key handler", () => {
  const seen = [];
  dispatchRemoteKey({
    message: { key: "left", ts: 1 },
    handlers: {},
    onRemoteKey: () => {
      seen.push("fallback");
    },
  });
  assert.deepEqual(seen, ["fallback"]);
});

test("dispatchRemoteKey matches code_xx keys literally", () => {
  const seen = [];
  dispatchRemoteKey({
    message: { key: "code_ab", ts: 1 },
    handlers: {
      code_ab: () => {
        seen.push("code");
      },
    },
    onRemoteKey: () => {
      seen.push("fallback");
    },
  });
  assert.deepEqual(seen, ["code"]);
});
