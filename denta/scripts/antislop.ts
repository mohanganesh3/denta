import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const roots = ["apps/web", "packages/ui"];
const denied = [
  "from-purple-",
  "to-pink-",
  "bg-gradient-to-",
  "shadow-2xl",
  "text-gradient",
  "from-violet-",
  "supercharge",
  "unleash",
  "revolutionize",
  "next-gen",
  "seamlessly",
  "effortlessly",
  "🚀",
  "✨",
  "💡",
  "🎉",
  "transition-all"
];

const allowedExtensions = new Set([".css", ".md", ".mdx", ".ts", ".tsx"]);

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
      if (entry !== "node_modules" && entry !== ".next" && entry !== "dist" && entry !== "storybook-static") {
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

const tokenFile = "packages/ui/tokens.css";
const tokens = readFileSync(tokenFile, "utf8");
for (const required of ["#fafaf7", "#0b0b0c", "#0e0e11", "#0f6b5c"]) {
  if (!tokens.includes(required)) {
    failures.push(`${tokenFile} is missing ${required}`);
  }
}

if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exit(1);
}

console.log("antislop: green");
