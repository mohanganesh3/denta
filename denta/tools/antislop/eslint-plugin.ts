const deniedPatterns: Array<[string, RegExp]> = [
  ["purple gradients", /\b(from-purple-|to-pink-|bg-gradient-to-)/],
  ["text gradient", /\btext-gradient\b|background-clip:\s*text/],
  ["default card shadow", /\bshadow-(sm|md|2xl)\b/],
  ["large dense radius", /\brounded-(2xl|3xl)\b/],
  ["viewport height", /\bh-screen\b/],
  ["generic product copy", /built for the modern|supercharge|unleash|revolutionize|seamlessly/i],
  ["purple accent", /#6366f1|#8b5cf6|#a855f7|\bpurple\b|\bviolet\b/i],
  ["generic empty state", /No data available/]
];

function reportLiteral(context: any, node: any, value: string): void {
  for (const [label, pattern] of deniedPatterns) {
    if (pattern.test(value)) {
      context.report({ node, message: `Denta anti-slop violation: ${label}` });
    }
  }
}

const plugin = {
  rules: {
    "no-denta-slop": {
      meta: {
        type: "problem",
        docs: {
          description: "Blocks Denta UI anti-patterns that make product screens feel generated."
        }
      },
      create(context: any) {
        return {
          Literal(node: any) {
            if (typeof node.value === "string") {
              reportLiteral(context, node, node.value);
            }
          },
          TemplateElement(node: any) {
            reportLiteral(context, node, node.value.raw);
          },
          JSXAttribute(node: any) {
            if (node.name?.name === "className" && node.value?.type === "Literal") {
              reportLiteral(context, node, node.value.value);
            }
          }
        };
      }
    }
  }
};

export default plugin;
