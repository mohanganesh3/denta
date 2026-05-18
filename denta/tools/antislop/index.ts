import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { runDomChecks } from "./dom-checker";

type StaticRule = {
  id: string;
  message: string;
  pattern: RegExp;
  roots?: string[];
};

const scanRoots = ["apps/web", "packages/ui"];
const allowedExtensions = new Set([".css", ".md", ".mdx", ".ts", ".tsx"]);
const excludedDirectories = new Set(["node_modules", ".next", "dist", "storybook-static"]);

const staticRules: StaticRule[] = [
  {
    id: "no-purple-gradient",
    message: "purple or generic gradient utility",
    pattern: /\b(from-purple-[\w-]+|to-pink-[\w-]+|bg-gradient-to-[\w-]+)\b/
  },
  {
    id: "no-text-gradient",
    message: "text gradient treatment",
    pattern: /\btext-gradient\b|background-clip:\s*text/
  },
  {
    id: "no-grid-cols-3",
    message: "three-card grid without intentional marker",
    pattern: /grid-cols-3(?![\s\S]{0,120}data-grid=["']intentional["'])/
  },
  {
    id: "no-default-shadows",
    message: "default shadow hierarchy",
    pattern: /\bshadow-(sm|md|2xl)\b/
  },
  {
    id: "no-h-screen",
    message: "h-screen viewport lock",
    pattern: /\bh-screen\b/
  },
  {
    id: "no-generic-copy",
    message: "generic generated product copy",
    pattern: /built for the modern|supercharge|unleash|revolutionize|seamlessly/i
  },
  {
    id: "no-ui-emoji",
    message: "production UI emoji",
    pattern: /[✨🚀⚡💎🎉💡🔧🚧]/
  },
  {
    id: "no-large-dense-radius",
    message: "large radius on product surface",
    pattern: /\brounded-(2xl|3xl)\b/
  },
  {
    id: "no-stock-art",
    message: "stock illustration source",
    pattern: /undraw\.co|storyset\.com|unsplash\.com|empty\.svg|no-data\.svg/i
  },
  {
    id: "no-purple-accent",
    message: "purple or indigo accent color",
    pattern: /#6366f1|#8b5cf6|#a855f7|\bcolor:\s*(purple|violet)\b/i
  },
  {
    id: "no-generic-empty",
    message: "generic empty-state text",
    pattern: /No data available/
  },
  {
    id: "inter-tight-only",
    message: "Inter without Inter Tight",
    pattern: /font-family:\s*["']?Inter["']?(?!\s+Tight)/i
  }
];

function filesUnder(root: string): string[] {
  if (!existsSync(root)) {
    return [];
  }

  const found: string[] = [];
  for (const entry of readdirSync(root)) {
    const path = join(root, entry);
    const stat = statSync(path);
    if (stat.isDirectory()) {
      if (!excludedDirectories.has(entry)) {
        found.push(...filesUnder(path));
      }
      continue;
    }
    if (allowedExtensions.has(extname(path))) {
      found.push(path);
    }
  }
  return found;
}

function staticScan(): string[] {
  const failures: string[] = [];
  for (const root of scanRoots) {
    for (const path of filesUnder(root)) {
      const body = readFileSync(path, "utf8");
      for (const rule of staticRules) {
        if (rule.roots && !rule.roots.some((allowedRoot) => path.startsWith(allowedRoot))) {
          continue;
        }
        if (rule.pattern.test(body)) {
          failures.push(`${relative(process.cwd(), path)}: ${rule.message} (${rule.id})`);
        }
      }
      if (body.includes("data-denta-product-page")) {
        for (const [needle, label] of [
          ["data-copilot", "structural copilot panel"],
          ["LoadingSkeleton", "loading skeleton"],
          ["retry", "retry affordance"],
          ["aria-sort", "visible sort indicator"]
        ] as const) {
          if (!body.includes(needle)) {
            failures.push(`${relative(process.cwd(), path)}: missing ${label}`);
          }
        }
      }
    }
  }
  return failures;
}

function tokenScan(): string[] {
  const tokenFile = "packages/ui/tokens.css";
  const failures: string[] = [];
  const tokens = readFileSync(tokenFile, "utf8");
  const requiredTokens = [
    "--bg-0: #fafaf8",
    "--bg-1: #f3f3f0",
    "--bg-2: #e8e8e4",
    "--bg-surface: #ffffff",
    "--dark-bg-0: #0b0c0e",
    "--accent: #0d7c66",
    "--accent-hover: #0a6b58",
    "--positive: #1a7f4c",
    "--warning: #b8860b",
    "--danger: #c03030",
    "--font-body: \"Inter Tight\"",
    "--font-mono: \"Geist Mono\"",
    "--font-display: \"Fraunces\"",
    "--row-height: 32px",
    "--row-height-compact: 28px",
    "--duration: 200ms",
    "--ease: cubic-bezier(0.22, 1, 0.36, 1)"
  ];
  for (const token of requiredTokens) {
    if (!tokens.includes(token)) {
      failures.push(`${tokenFile}: missing token ${token}`);
    }
  }
  return failures;
}

function honestPreviewScan(): string[] {
  const failures: string[] = [];
  const candidateFiles = [
    "packages/agent/src/denta_agent/preview.py",
    "apps/web/app/inventory/page.tsx",
    "apps/web/app/payroll/page.tsx",
    "apps/web/app/voice/inbound/page.tsx"
  ].filter((path) => existsSync(path));

  for (const path of candidateFiles) {
    const body = readFileSync(path, "utf8");
    const isPreviewSurface =
      path.includes("packages/agent") ||
      (body.includes("data-denta-product-page") &&
        (body.includes("Inventory") || body.includes("Payroll") || body.includes("Inbound")));
    if (!isPreviewSurface) {
      continue;
    }
    for (const phrase of ["I don't have", "here's what I CAN do"]) {
      if (!body.includes(phrase)) {
        failures.push(`${path}: missing honest-preview phrase: ${phrase}`);
      }
    }
    if (!["in our pipeline", "wired up", "not wired up yet", "not_wired"].some((phrase) => body.includes(phrase))) {
      failures.push(`${path}: missing preview wiring phrase`);
    }
    for (const phrase of ["We're working on it", "This feature is currently unavailable", "Premium"]) {
      if (body.includes(phrase)) {
        failures.push(`${path}: banned preview phrase: ${phrase}`);
      }
    }
  }
  return failures;
}

export async function runAntislop(): Promise<void> {
  const failures = [...staticScan(), ...tokenScan(), ...honestPreviewScan()];
  const url = process.env.ANTISLOP_URL;

  if (url) {
    const result = await runDomChecks(url);
    failures.push(...result.failures);
  }

  if (failures.length > 0) {
    console.error(failures.join("\n"));
    process.exit(1);
  }

  console.log("antislop: green");
}
