// Adds opt-in analytics to the deploy artifact, never to the source or CLI.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";

const key = process.env.AGENTIX_POSTHOG_PROJECT_TOKEN?.trim();
if (!key) {
  console.log("Agentix analytics disabled (no project token).");
  process.exit(0);
}
if (!/^phc_[a-zA-Z0-9]{20,100}$/u.test(key)) throw new Error("Expected a PostHog public project token, not a personal key.");

const product = "rea-faang";
const origin = "https://enzovezzaro.github.io";
const prefix = "/rea-faang";
const eligible = /^\/(?:index\.html|docs\/[a-z-]+\.html|catalog\/index\.html)$/u;
const artifact = resolve(process.argv[2]);
const output = join(artifact, "_agentix_analytics");
const scriptURL = `${prefix}/_agentix_analytics/preferences.js`;

function* htmlFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) yield* htmlFiles(file);
    else if (entry.isFile() && file.endsWith(".html")) yield file;
  }
}

const paths = new Set();
const pages = [];
for (const file of htmlFiles(artifact)) {
  const staticPath = "/" + relative(artifact, file).split("\\").join("/");
  if (!eligible.test(staticPath)) continue;
  const html = readFileSync(file, "utf8");
  if (!/<\/body\s*>/i.test(html) || html.includes(scriptURL)) throw new Error(`Unexpected HTML: ${staticPath}`);
  paths.add(prefix + staticPath);
  if (staticPath.endsWith("/index.html")) {
    const route = staticPath.slice(0, -"index.html".length);
    paths.add(prefix + route);
    if (route !== "/") paths.add(prefix + route.slice(0, -1));
  } else paths.add(prefix + staticPath.slice(0, -".html".length));
  pages.push([file, html]);
}
if (!pages.length) throw new Error("No eligible public HTML files in Pages artifact.");

const archiveDigest = "Wm82/w7adJGma73SlCwDcdSdnze7a8+rXeI5mbTDbVrvwZyUO5HGIJYRdne3NQR7eB7Xx/kdlhA2vqxuzYT5TQ==";
const staging = mkdtempSync(join(tmpdir(), "agentix-sdk-"));
try {
  const version = "1.454.1";
  execFileSync("npm", ["pack", "--ignore-scripts", "--silent", `posthog-js@${version}`], { cwd: staging, timeout: 60_000 });
  const archive = join(staging, `posthog-js-${version}.tgz`);
  if (createHash("sha512").update(readFileSync(archive)).digest("base64") !== archiveDigest) throw new Error("PostHog SDK integrity check failed.");
  const sdk = execFileSync("tar", ["-xOf", archive, "package/dist/array.no-external.js"], { maxBuffer: 2 ** 22 });
  const client = readFileSync(new URL("./analytics-preferences.js", import.meta.url), "utf8");
  const config = { projectKey: key, origin, product, paths: [...paths].sort() };
  mkdirSync(output, { recursive: true });
  writeFileSync(join(output, "posthog.js"), sdk);
  writeFileSync(join(output, "preferences.js"), client.replace("/* @config */ null", () => JSON.stringify(config)));
  for (const [file, html] of pages) {
    writeFileSync(file, html.replace(/<\/body\s*>/i, `<script src="${scriptURL}" defer></script>\n</body>`));
  }
  console.log(`Prepared opt-in analytics for ${pages.length} public pages (${product}).`);
} finally {
  rmSync(staging, { recursive: true, force: true });
}
