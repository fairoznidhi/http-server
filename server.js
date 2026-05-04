const net = require("net");

const PORT = 3000;
const HOST = "127.0.0.1";

// parse req

function parseRequest(raw) {
  const text = raw;
  const headerEnd = text.indexOf("\r\n\r\n");
  const headerSection = headerEnd === -1 ? text : text.slice(0, headerEnd);
  const body = headerEnd === -1 ? "" : text.slice(headerEnd + 4);

  const lines = headerSection.split("\r\n");
  const [method, path, version] = lines[0].split(" ");

  const headers = {};
  for (let i = 1; i < lines.length; i++) {
    const colon = lines[i].indexOf(":");
    if (colon === -1) continue;
    const key = lines[i].slice(0, colon).trim().toLowerCase();
    const val = lines[i].slice(colon + 1).trim();
    headers[key] = val;
  }

  return { method, path, version, headers, body };
}

// --- response builder ---

const STATUS_TEXT = {
  200: "OK",
  201: "Created",
  400: "Bad Request",
  404: "Not Found",
  405: "Method Not Allowed",
  500: "Internal Server Error",
};

function buildResponse(status, headers, body) {
  const statusLine = `HTTP/1.0 ${status} ${STATUS_TEXT[status] ?? "Unknown"}\r\n`;
  const defaultHeaders = {
    "Content-Type": "text/plain",
    "Content-Length": Buffer.byteLength(body).toString(),
    Connection: "close",
    ...headers,
  };
  const headerLines = Object.entries(defaultHeaders)
    .map(([k, v]) => `${k}: ${v}`)
    .join("\r\n");
  return `${statusLine}${headerLines}\r\n\r\n${body}`;
}

// --- router ---

const routes = [];

function addRoute(method, path, handler) {
  routes.push({ method: method.toUpperCase(), path, handler });
}

function dispatch(req) {
  for (const route of routes) {
    if (route.method === req.method && route.path === req.path) {
      return route.handler(req);
    }
  }
  // check if path exists but method is wrong
  const pathExists = routes.some((r) => r.path === req.path);
  if (pathExists) {
    return { status: 405, headers: {}, body: "Method Not Allowed" };
  }
  return { status: 404, headers: {}, body: "Not Found" };
}

// --- define routes ---

addRoute("GET", "/", (req) => ({
  status: 200,
  headers: { "Content-Type": "text/plain" },
  body: "Hello from raw HTTP/1.0 server!",
}));

addRoute("GET", "/hello", (req) => ({
  status: 200,
  headers: { "Content-Type": "text/plain" },
  body: "Hello, world!",
}));

addRoute("POST", "/echo", (req) => ({
  status: 200,
  headers: { "Content-Type": "text/plain" },
  body: req.body,
}));

const server = net.createServer((socket) => {
  socket.on("data", (chunk) => {
    console.log(chunk);
    const raw = chunk.toString();
    console.log(JSON.stringify(raw));
    let req;
    try {
      req = parseRequest(raw);
    } catch (err) {
      socket.write(buildResponse(400, {}, "Bad Request"));
      socket.end();
      return;
    }

    if (!req.method || !req.path) {
      socket.write(buildResponse(400, {}, "Bad Request"));
      socket.end();
      return;
    }

    const { status, headers, body } = dispatch(req);
    socket.write(buildResponse(status, headers, body));
    socket.end();
  });

  socket.on("error", (err) => {
    console.error("socket error:", err.message);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`HTTP/1.0 server listening on http://${HOST}:${PORT}`);
});
