import { copyFileSync, cpSync, mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "www");

rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });

for (const file of ["index.html", "styles.css", "app.js"]) {
  copyFileSync(resolve(root, file), resolve(output, file));
}

cpSync(resolve(root, "assets/audio"), resolve(output, "assets/audio"), { recursive: true });
