const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

loadEnvFile();

const PORT = Number(process.env.PORT || 3000);
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || "";
const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL || "";
const OPENROUTER_SITE_URL = process.env.OPENROUTER_SITE_URL || `http://localhost:${PORT}`;
const OPENROUTER_SITE_NAME = process.env.OPENROUTER_SITE_NAME || "OpenRouter Chat Demo";
const PUBLIC_DIR = path.join(__dirname, "public");
const MAX_BODY_SIZE = 1_000_000;

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (req.method === "POST" && url.pathname === "/api/chat") {
      await handleChatRequest(req, res);
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/config") {
      sendJson(res, 200, {
        model: OPENROUTER_MODEL,
      });
      return;
    }

    if (req.method === "GET") {
      serveStaticFile(url.pathname, res);
      return;
    }

    sendJson(res, 405, { error: "Method not allowed." });
  } catch (error) {
    console.error(error);
    sendJson(res, 500, { error: "Internal server error." });
  }
});

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});

async function handleChatRequest(req, res) {
  if (!OPENROUTER_API_KEY) {
    sendJson(res, 500, { error: "Missing OPENROUTER_API_KEY in .env." });
    return;
  }

  if (!OPENROUTER_MODEL) {
    sendJson(res, 500, { error: "Missing OPENROUTER_MODEL in .env." });
    return;
  }

  const rawBody = await readRequestBody(req);
  let body;

  try {
    body = JSON.parse(rawBody);
  } catch {
    sendJson(res, 400, { error: "Invalid JSON body." });
    return;
  }

  const messages = Array.isArray(body.messages) ? body.messages : [];

  if (messages.length === 0) {
    sendJson(res, 400, { error: "messages is required." });
    return;
  }

  const sanitizedMessages = messages
    .filter((message) => message && typeof message === "object")
    .map((message) => ({
      role: message.role === "assistant" ? "assistant" : "user",
      content: typeof message.content === "string" ? message.content.trim() : "",
    }))
    .filter((message) => message.content.length > 0);

  if (sanitizedMessages.length === 0) {
    sendJson(res, 400, { error: "messages must contain text." });
    return;
  }

  const upstreamResponse = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
      "HTTP-Referer": OPENROUTER_SITE_URL,
      "X-Title": OPENROUTER_SITE_NAME,
    },
    body: JSON.stringify({
      model: OPENROUTER_MODEL,
      messages: sanitizedMessages,
    }),
  });

  const upstreamText = await upstreamResponse.text();
  let upstreamJson = null;

  try {
    upstreamJson = JSON.parse(upstreamText);
  } catch {
    upstreamJson = null;
  }

  if (!upstreamResponse.ok) {
    const message =
      upstreamJson?.error?.message ||
      upstreamJson?.message ||
      `OpenRouter request failed with status ${upstreamResponse.status}.`;

    sendJson(res, upstreamResponse.status, {
      error: message,
      details: upstreamJson,
    });
    return;
  }

  const reply = upstreamJson?.choices?.[0]?.message?.content;

  if (typeof reply !== "string" || reply.length === 0) {
    sendJson(res, 502, { error: "OpenRouter returned an empty response.", details: upstreamJson });
    return;
  }

  sendJson(res, 200, {
    reply,
    usage: upstreamJson.usage || null,
    model: upstreamJson.model || OPENROUTER_MODEL,
  });
}

async function readRequestBody(req) {
  let size = 0;
  const chunks = [];

  for await (const chunk of req) {
    size += chunk.length;

    if (size > MAX_BODY_SIZE) {
      throw new Error("Request body too large.");
    }

    chunks.push(chunk);
  }

  return Buffer.concat(chunks).toString("utf8");
}

function serveStaticFile(requestPath, res) {
  const normalizedPath = requestPath === "/" ? "/index.html" : requestPath;
  const safePath = path.normalize(normalizedPath).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendPlainText(res, 403, "Forbidden");
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      if (error.code === "ENOENT") {
        sendPlainText(res, 404, "Not found");
        return;
      }

      sendPlainText(res, 500, "Internal server error");
      return;
    }

    res.writeHead(200, { "Content-Type": getContentType(filePath) });
    res.end(data);
  });
}

function getContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const typeMap = {
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
  };

  return typeMap[ext] || "application/octet-stream";
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function sendPlainText(res, statusCode, text) {
  res.writeHead(statusCode, { "Content-Type": "text/plain; charset=utf-8" });
  res.end(text);
}

function loadEnvFile() {
  const envPath = path.join(__dirname, ".env");

  if (!fs.existsSync(envPath)) {
    return;
  }

  const contents = fs.readFileSync(envPath, "utf8");

  for (const line of contents.split(/\r?\n/)) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separatorIndex = trimmed.indexOf("=");

    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    let value = trimmed.slice(separatorIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}
