const { app, BrowserWindow, protocol } = require("electron");
const { readFile } = require("node:fs/promises");
const path = require("node:path");

const appRoot = path.join(app.getAppPath(), "www");
const contentTypes = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".mp3", "audio/mpeg"],
]);

protocol.registerSchemesAsPrivileged([
  {
    scheme: "vibey",
    privileges: { standard: true, secure: true, supportFetchAPI: true },
  },
]);

async function serveAppFile(request) {
  const url = new URL(request.url);
  if (url.hostname !== "app") return new Response("Not found", { status: 404 });

  const requestPath = decodeURIComponent(url.pathname);
  const relativePath = requestPath === "/" ? "index.html" : requestPath.slice(1);
  const filePath = path.resolve(appRoot, relativePath);
  const relativeFilePath = path.relative(appRoot, filePath);
  if (relativeFilePath.startsWith("..") || path.isAbsolute(relativeFilePath)) {
    return new Response("Forbidden", { status: 403 });
  }

  let contents;
  try {
    contents = await readFile(filePath);
  } catch (error) {
    if (error.code === "ENOENT") return new Response("Not found", { status: 404 });
    throw error;
  }

  const contentType = contentTypes.get(path.extname(filePath).toLowerCase()) ?? "application/octet-stream";
  return new Response(contents, {
    headers: {
      "Content-Type": contentType,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function createWindow() {
  const window = new BrowserWindow({
    width: 960,
    height: 720,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith("vibey://app/")) event.preventDefault();
  });
  window.loadURL("vibey://app/").catch((error) => {
    console.error("Could not load the local Vibey app.", error);
    app.quit();
  });
}

app.whenReady().then(() => {
  protocol.handle("vibey", serveAppFile);
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
