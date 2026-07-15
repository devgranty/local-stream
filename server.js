#!/usr/bin/env node

const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");

const port = Number(process.env.PORT || 8080);
const host = process.env.HOST || "0.0.0.0";
const rootDir = path.resolve(process.env.ROOT || "C:/Users/grant");
const cacheMaxAge = Number(process.env.CACHE_MAX_AGE || 0);

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".gif": "image/gif",
  ".htm": "text/html; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".ogg": "audio/ogg",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webm": "video/webm",
  ".xml": "application/xml; charset=utf-8",
  ".zip": "application/zip",
};

function getMimeType(filePath) {
  return (
    mimeTypes[path.extname(filePath).toLowerCase()] ||
    "application/octet-stream"
  );
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
  });
  res.end(JSON.stringify(payload));
}

function ensureInsideRoot(targetPath) {
  const normalizedRoot = path.resolve(rootDir);
  const normalizedTarget = path.resolve(targetPath);
  const relative = path.relative(normalizedRoot, normalizedTarget);
  return (
    relative === "" ||
    (!relative.startsWith("..") && !path.isAbsolute(relative))
  );
}

function parseRange(rangeHeader, size) {
  if (!rangeHeader || !rangeHeader.startsWith("bytes=")) return null;
  const match = rangeHeader.match(/^bytes=(\d*)-(\d*)$/);
  if (!match) return null;

  const start = match[1] ? Number(match[1]) : 0;
  const end = match[2] ? Number(match[2]) : size - 1;

  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  if (start < 0 || end < start || start >= size) return null;
  if (end >= size) return { start, end: size - 1 };
  return { start, end };
}

function serveFile(req, res, filePath) {
  fs.stat(filePath, (err, stat) => {
    if (err) {
      if (err.code === "ENOENT") {
        sendJson(res, 404, { error: "Not found" });
      } else {
        sendJson(res, 500, { error: "Unable to read file" });
      }
      return;
    }

    if (stat.isDirectory()) {
      const indexPath = path.join(filePath, "index.html");
      fs.access(indexPath, fs.constants.F_OK, (accessErr) => {
        if (!accessErr) {
          serveFile(req, res, indexPath);
          return;
        }
        const entries = [];
        fs.readdir(filePath, { withFileTypes: true }, (readErr, items) => {
          if (readErr) {
            sendJson(res, 500, { error: "Unable to list directory" });
            return;
          }
          items.sort((a, b) => a.name.localeCompare(b.name));
          items.forEach((item) => {
            entries.push({
              name: item.name,
              type: item.isDirectory() ? "dir" : "file",
            });
          });

          const baseUrl = req.url === "/" ? "/" : req.url.replace(/\/$/, "");
          const parentLink =
            baseUrl === "/"
              ? "/"
              : baseUrl.replace(/\/$/, "").split("/").slice(0, -1).join("/") ||
                "/";
          const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Index of ${escapeHtml(req.url)}</title>
    <style>body{font-family:Arial,sans-serif;max-width:900px;margin:2rem auto;padding:0 1rem;}a{color:#0366d6;text-decoration:none;}a:hover{text-decoration:underline;}</style>
  </head>
  <body>
    <h1>Index of ${escapeHtml(req.url)}</h1>
    <p><a href="${escapeHtml(parentLink)}">⬆ Parent</a></p>
    <ul>${entries
      .map((entry) => {
        const href = `${baseUrl}/${encodeURIComponent(entry.name)}`.replace(
          /\/\//g,
          "/",
        );
        return `<li><a href="${escapeHtml(href)}">${escapeHtml(entry.name)}</a> ${entry.type === "dir" ? "/" : ""}</li>`;
      })
      .join("")}</ul>
  </body>
</html>`;
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          res.end(html);
        });
      });
      return;
    }

    const mimeType = getMimeType(filePath);
    const isDownload =
      req.url.includes("download=1") ||
      req.url.includes("download=true") ||
      req.url.includes("download");
    const disposition = isDownload ? "attachment" : "inline";
    const fileName = path.basename(filePath);

    if (req.method === "HEAD") {
      res.writeHead(200, {
        "Content-Type": mimeType,
        "Content-Length": stat.size,
        "Accept-Ranges": "bytes",
        "Cache-Control": `public, max-age=${cacheMaxAge}`,
        "Content-Disposition": `${disposition}; filename="${fileName}"`,
      });
      res.end();
      return;
    }

    const rangeHeader = req.headers.range;
    const range = parseRange(rangeHeader, stat.size);

    if (rangeHeader && !range) {
      res.writeHead(416, {
        "Content-Range": `bytes */${stat.size}`,
        "Accept-Ranges": "bytes",
      });
      res.end();
      return;
    }

    if (range) {
      res.writeHead(206, {
        "Content-Type": mimeType,
        "Content-Length": range.end - range.start + 1,
        "Accept-Ranges": "bytes",
        "Cache-Control": `public, max-age=${cacheMaxAge}`,
        "Content-Range": `bytes ${range.start}-${range.end}/${stat.size}`,
        "Content-Disposition": `${disposition}; filename="${fileName}"`,
      });
      const stream = fs.createReadStream(filePath, {
        start: range.start,
        end: range.end,
      });
      stream.on("error", () => {
        if (!res.headersSent) res.writeHead(500);
        res.end();
      });
      stream.pipe(res);
      return;
    }

    res.writeHead(200, {
      "Content-Type": mimeType,
      "Content-Length": stat.size,
      "Accept-Ranges": "bytes",
      "Cache-Control": `public, max-age=${cacheMaxAge}`,
      "Content-Disposition": `${disposition}; filename="${fileName}"`,
    });

    const stream = fs.createReadStream(filePath);
    stream.on("error", () => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
    stream.pipe(res);
  });
}

const server = http.createServer((req, res) => {
  try {
    const requestUrl = new URL(
      req.url,
      `http://${req.headers.host || "localhost"}`,
    );
    const pathname = decodeURIComponent(requestUrl.pathname);
    const relativePath = pathname === "/" ? "" : pathname.replace(/^\/+/, "");
    const requestedPath = path.resolve(rootDir, relativePath || ".");

    if (!ensureInsideRoot(requestedPath)) {
      sendJson(res, 403, { error: "Access denied" });
      return;
    }

    fs.stat(requestedPath, (err, stat) => {
      if (err) {
        if (err.code === "ENOENT") {
          sendJson(res, 404, { error: "Not found" });
        } else {
          sendJson(res, 500, { error: "Unable to access path" });
        }
        return;
      }

      serveFile(req, res, requestedPath);
    });
  } catch (error) {
    sendJson(res, 400, { error: "Bad request" });
  }
});

server.listen(port, host, () => {
  const addresses = [];
  const interfaces = os.networkInterfaces();
  Object.keys(interfaces).forEach((name) => {
    interfaces[name].forEach((entry) => {
      if (entry.family === "IPv4" && !entry.internal) {
        addresses.push(entry.address);
      }
    });
  });

  console.log(`File server running at http://${host}:${port}/`);
  if (addresses.length) {
    console.log(
      `Local network URLs: ${addresses.map((address) => `http://${address}:${port}/`).join(", ")}`,
    );
  }
  console.log(`Serving files from: ${rootDir}`);
  console.log(
    "Use ?download=1 to force download. Use Range requests for streaming.",
  );
});
