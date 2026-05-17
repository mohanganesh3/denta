import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const roots = ["apps/web", "packages/ui", "packages/voice"];
const denied = ["SARVAM_API_KEY", "JWT_SECRET", "sk_live_", "sk_test_"];
const allowedExtensions = new Set([".css", ".js", ".jsx", ".json", ".ts", ".tsx"]);

function extensionOf(path: string): string {
  const dot = path.lastIndexOf(".");
  return dot === -1 ? "" : path.slice(dot);
}

function filesUnder(root: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(root)) {
    const path = join(root, entry);
    const stat = statSync(path);
    if (stat.isDirectory()) {
      if (entry !== "node_modules" && entry !== ".next" && entry !== "dist") {
        found.push(...filesUnder(path));
      }
      continue;
    }
    if (allowedExtensions.has(extensionOf(path))) {
      found.push(path);
    }
  }
  return found;
}

const failures: string[] = [];
for (const root of roots) {
  for (const path of filesUnder(root)) {
    const body = readFileSync(path, "utf8");
    for (const pattern of denied) {
      if (body.includes(pattern)) {
        failures.push(`${relative(process.cwd(), path)} contains ${pattern}`);
      }
    }
  }
}

if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exit(1);
}

console.log("secret scan: green");
