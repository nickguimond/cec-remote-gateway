const isNonEmptyString = (value) =>
  typeof value === "string" && value.trim().length > 0;

export const parseRemoteKeyMessage = (rawData) => {
  if (typeof rawData !== "string") {
    return null;
  }
  let parsed;
  try {
    parsed = JSON.parse(rawData);
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== "object") {
    return null;
  }
  const { key, ts } = parsed;
  if (!isNonEmptyString(key) || !Number.isFinite(ts)) {
    return null;
  }
  return { key: String(key), ts: Number(ts) };
};

export const buildRemoteKeyWebSocketUrl = (locationLike) => {
  const protocol = String(locationLike.protocol ?? "");
  const host = String(locationLike.host ?? "");
  const scheme = protocol === "https:" ? "wss:" : "ws:";
  return `${scheme}//${host}`;
};

export const resolveRemoteKeyWebSocketUrl = ({ url, locationLike }) => {
  if (isNonEmptyString(url)) {
    return String(url).trim();
  }
  if (locationLike != null && typeof locationLike === "object") {
    return buildRemoteKeyWebSocketUrl(locationLike);
  }
  const loc = globalThis.location;
  if (
    typeof loc === "object" &&
    loc !== null &&
    isNonEmptyString(loc.host ?? "")
  ) {
    return buildRemoteKeyWebSocketUrl(loc);
  }
  throw new TypeError(
    "Pass a non-empty url, locationLike, or use this API in a browser with location.host",
  );
};

export const normalizeRemoteKeyForHandlerLookup = (key) =>
  String(key).startsWith("code_") ? String(key) : String(key).toLowerCase();

export const dispatchRemoteKey = ({ message, handlers, onRemoteKey }) => {
  const lookup = normalizeRemoteKeyForHandlerLookup(message.key);
  const specific = handlers[lookup];
  if (typeof specific === "function") {
    return specific(message);
  }
  if (typeof onRemoteKey === "function") {
    return onRemoteKey(message);
  }
  return undefined;
};

const settlePossiblePromise = (outcome) => {
  if (outcome instanceof Promise) {
    void outcome.catch(() => {});
  }
};

const buildInitialHandlers = ({
  handlers: initialHandlers = {},
  onBackPressed,
  onLeftPressed,
  onRightPressed,
  onUpPressed,
  onDownPressed,
  onSelectPressed,
}) => {
  const merged = { ...initialHandlers };
  const pairs = [
    ["back", onBackPressed],
    ["left", onLeftPressed],
    ["right", onRightPressed],
    ["up", onUpPressed],
    ["down", onDownPressed],
    ["select", onSelectPressed],
  ];
  pairs.forEach(([keyName, handler]) => {
    if (typeof handler === "function") {
      merged[keyName] = handler;
    }
  });
  return merged;
};

export const startRemoteKeyWebSocket = ({
  url,
  locationLike,
  handlers: initialHandlersOption,
  onBackPressed,
  onLeftPressed,
  onRightPressed,
  onUpPressed,
  onDownPressed,
  onSelectPressed,
  onRemoteKey,
  onAnyRemoteKey,
  reconnectDelayMs = 3000,
  onConnectionChange,
}) => {
  const resolvedUrl = resolveRemoteKeyWebSocketUrl({ url, locationLike });
  let stopped = false;
  let reconnectTimer = null;
  let socketRef = null;
  const handlerStore = buildInitialHandlers({
    handlers: initialHandlersOption,
    onBackPressed,
    onLeftPressed,
    onRightPressed,
    onUpPressed,
    onDownPressed,
    onSelectPressed,
  });
  let fallbackOnRemoteKey = onAnyRemoteKey ?? onRemoteKey;

  const runDispatch = (message) => {
    const outcome = dispatchRemoteKey({
      message,
      handlers: handlerStore,
      onRemoteKey: fallbackOnRemoteKey,
    });
    settlePossiblePromise(outcome);
  };

  const setHandlers = (partial) => {
    Object.entries(partial).forEach(([keyName, value]) => {
      if (value === undefined || value === null) {
        delete handlerStore[keyName];
        return;
      }
      if (typeof value === "function") {
        handlerStore[keyName] = value;
      }
    });
  };

  const onKey = (keyName, handler) => {
    setHandlers({ [keyName]: handler });
  };

  const scheduleReconnect = () => {
    if (stopped) {
      return;
    }
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, reconnectDelayMs);
  };

  const connect = () => {
    if (stopped) {
      return;
    }
    const WebSocketImpl = globalThis.WebSocket;
    if (WebSocketImpl === undefined) {
      return;
    }
    const socket = new WebSocketImpl(resolvedUrl);
    socketRef = socket;

    socket.addEventListener("open", () => {
      if (stopped) {
        return;
      }
      onConnectionChange?.({ phase: "open", url: resolvedUrl });
    });

    socket.addEventListener("message", (eventMessage) => {
      if (stopped) {
        return;
      }
      const parsed = parseRemoteKeyMessage(eventMessage.data);
      if (parsed !== null) {
        runDispatch(parsed);
      }
    });

    socket.addEventListener("close", () => {
      socketRef = null;
      if (stopped) {
        return;
      }
      onConnectionChange?.({ phase: "close", url: resolvedUrl });
      scheduleReconnect();
    });

    socket.addEventListener("error", () => {
      if (stopped) {
        return;
      }
      onConnectionChange?.({ phase: "error", url: resolvedUrl });
    });
  };

  connect();

  return {
    stop: () => {
      stopped = true;
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (socketRef !== null) {
        socketRef.close();
        socketRef = null;
      }
    },
    setHandlers,
    onKey,
    setOnRemoteKey: (handler) => {
      fallbackOnRemoteKey = typeof handler === "function" ? handler : undefined;
    },
    onBackPressed: (handler) => {
      onKey("back", handler);
    },
    onLeftPressed: (handler) => {
      onKey("left", handler);
    },
    onRightPressed: (handler) => {
      onKey("right", handler);
    },
    onUpPressed: (handler) => {
      onKey("up", handler);
    },
    onDownPressed: (handler) => {
      onKey("down", handler);
    },
    onSelectPressed: (handler) => {
      onKey("select", handler);
    },
  };
};
