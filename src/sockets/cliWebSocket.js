// const WebSocket = require("ws");
// const logger = require("../utils/logger");

// // companyId => extension => Set<WebSocket>
// const cliClients = new Map();

// /**
//  * Handle CLI socket connection
//  * One socket = one agent (extension)
//  */
// function handleCLISocket(ws, req) {
//   const params = new URLSearchParams(req.url.split("?")[1]);
//   const companyId = params.get("company_id");

//   const extension = params.get("extension");

//   if (!companyId || !extension) {
//     ws.close(1008, "companyId and extension required");
//     return;
//   }

//   ws.companyId = companyId;
//   ws.extension = extension;

//   if (!cliClients.has(companyId)) {
//     cliClients.set(companyId, new Map());
//   }

//   const companyExtensions = cliClients.get(companyId);

//   if (!companyExtensions.has(extension)) {
//     companyExtensions.set(extension, new Set());
//   }

//   companyExtensions.get(extension).add(ws);

//   logger.info("ws:cli-connected", {
//     socketId: ws.id,
//     extension,
//     companyId,
//   });

//   ws.on("close", () => {
//     const companyExtensions = cliClients.get(companyId);

//     companyExtensions?.get(extension)?.delete(ws);

//     if (companyExtensions?.get(extension)?.size === 0) {
//       companyExtensions.delete(extension);
//     }

//     if (companyExtensions?.size === 0) {
//       cliClients.delete(companyId);
//     }
//     logger.info("ws:cli-disconnected", {
//       socketId: ws.id,
//       extension,
//       companyId,
//     });
//   });

//   ws.on("error", (err) => {
//     logger.error("ws:cli-error", {
//       socketId: ws.id,
//       error: err.message,
//     });
//   });
// }

// /**
//  * Notify CLI to open for specific extension
//  */
// function notifyCLIOpen(companyId, extension, payload) {
//   const companyExtensions = cliClients.get(String(companyId));

//   if (!companyExtensions) return;
//   const clients = companyExtensions.get(String(extension));

//   if (!clients) return;

//   const message = JSON.stringify({
//     event: "CLI_OPEN",
//     data: payload,
//   });

//   clients.forEach((ws) => {
//     if (ws.readyState === WebSocket.OPEN) {
//       ws.send(message);
//     }
//   });

//   logger.info("ws:cli-open-sent", {
//     companyId,
//     extension,
//   });
// }

// module.exports = {
//   handleCLISocket,
//   notifyCLIOpen,
// };

const WebSocket = require("ws");
const logger = require("../utils/logger");

// companyId => extension => Set<WebSocket>
const cliClients = new Map();

function parseExtensions(req) {
  const queryString =
    req.url && req.url.includes("?") ? req.url.split("?")[1] : "";
  const params = new URLSearchParams(queryString);
  const companyId = params.get("company_id");

  const rawList = params.get("extensions") || params.get("extension") || "";
  const extensions = Array.from(
    new Set(
      rawList
        .split(",")
        .map((ext) => ext.trim())
        .filter(Boolean),
    ),
  );

  return { companyId: companyId ? String(companyId).trim() : null, extensions };
}

function registerSocketForExtension(companyId, extension, ws) {
  if (!cliClients.has(companyId)) {
    cliClients.set(companyId, new Map());
  }
  const companyExtensions = cliClients.get(companyId);

  if (!companyExtensions.has(extension)) {
    companyExtensions.set(extension, new Set());
  }
  companyExtensions.get(extension).add(ws);
}

function unregisterSocket(companyId, extension, ws) {
  const companyExtensions = cliClients.get(companyId);
  if (!companyExtensions) return;

  const sockets = companyExtensions.get(extension);
  if (sockets) {
    sockets.delete(ws);
    if (sockets.size === 0) {
      companyExtensions.delete(extension);
    }
  }

  if (companyExtensions.size === 0) {
    cliClients.delete(companyId);
  }
}

function handleCLISocket(ws, req) {
  const { companyId, extensions } = parseExtensions(req);

  if (!companyId || extensions.length === 0) {
    ws.close(1008, "company_id and extension(s) required");
    return;
  }

  ws.companyId = companyId;
  ws.extensions = extensions;

  extensions.forEach((ext) => registerSocketForExtension(companyId, ext, ws));

  logger.info("ws:cli-connected", {
    socketId: ws.id,
    companyId,
    extensions,
  });

  ws.on("close", () => {
    extensions.forEach((ext) => unregisterSocket(companyId, ext, ws));
    logger.info("ws:cli-disconnected", {
      socketId: ws.id,
      companyId,
      extensions,
    });
  });

  ws.on("error", (err) => {
    logger.error("ws:cli-error", {
      socketId: ws.id,
      extensions,
      error: err.message,
    });
  });
}

function sendToExtension(companyId, extension, eventName, payload) {
  const companyExtensions = cliClients.get(String(companyId));
  if (!companyExtensions) return;

  const clients = companyExtensions.get(String(extension));
  if (!clients) return;

  const message = JSON.stringify({
    event: eventName,
    data: payload,
  });

  clients.forEach((ws) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(message);
    }
  });

  logger.info("ws:event-sent", {
    event: eventName,
    companyId,
    extension,
    callId: payload.callId,
  });
}

function notifyCLIOpen(companyId, extension, payload) {
  sendToExtension(companyId, extension, "CLI_OPEN", payload);
}

function notifyCLICallEnded(companyId, extension, payload) {
  sendToExtension(companyId, extension, "CLI_CALL_ENDED", payload);
}

module.exports = {
  handleCLISocket,
  notifyCLIOpen,
  notifyCLICallEnded,
};
