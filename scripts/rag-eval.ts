import { existsSync } from "node:fs";
import path from "node:path";

// Load .env.local BEFORE importing app modules so Prisma sees DATABASE_URL.
// Use a dynamic import inside main() because ESM static imports are hoisted
// (and tsx compiles this file as CJS, so no top-level await).
const envPath = path.join(process.cwd(), ".env.local");
if (existsSync(envPath) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(envPath);
}

type EvalConfig = {
  label: string;
  embeddingProvider: "hash" | "local";
  rerankEnabled: boolean;
};

function parseArgs(argv: string[]): EvalConfig[] {
  const wantsLocal = argv.includes("--local") || argv.includes("--all");
  const wantsHash = argv.includes("--hash") || argv.includes("--all") || (!wantsLocal);
  const rerankOnly = argv.includes("--rerank-only");
  const noRerankOnly = argv.includes("--no-rerank-only");

  const configs: EvalConfig[] = [];
  const push = (embeddingProvider: "hash" | "local") => {
    if (!noRerankOnly) {
      configs.push({
        label: `${embeddingProvider}+rerank`,
        embeddingProvider,
        rerankEnabled: true,
      });
    }
    if (!rerankOnly) {
      configs.push({
        label: `${embeddingProvider}+no-rerank`,
        embeddingProvider,
        rerankEnabled: false,
      });
    }
  };

  if (wantsHash) push("hash");
  if (wantsLocal) push("local");
  return configs;
}

function fmt(n: number): string {
  return n.toFixed(3);
}

async function main() {
  const { runRetrievalEval } = await import("@/lib/rag-eval");
  const configs = parseArgs(process.argv.slice(2));
  if (!configs.length) {
    console.error("No eval configs selected. Use --hash, --local, or --all.");
    process.exit(1);
  }

  console.log("RAG retrieval eval (real pgvector + lexical + RRF + optional rerank)");
  console.log("Configs:", configs.map((c) => c.label).join(", "));
  console.log("Note: uses the real DB (creates & deletes a throwaway user per run).\n");

  const reports = [];
  for (const config of configs) {
    // Control the real code paths via env (read by embeddings/reranker modules).
    process.env.EMBEDDING_PROVIDER = config.embeddingProvider;
    process.env.RERANK_ENABLED = config.rerankEnabled ? "true" : "false";

    console.log(`\n=== Running: ${config.label} ===`);
    const report = await runRetrievalEval({
      label: config.label,
      rerankRequested: config.rerankEnabled,
    });
    reports.push(report);

    console.log(
      [
        `provider=${report.embeddingProvider}`,
        `rerankUsed=${report.rerankUsed}`,
        `MRR=${fmt(report.mrr)}`,
        `P@5=${fmt(report.precisionAt5)}`,
        `R@5=${fmt(report.recallAt5)}`,
        `avgLatencyMs=${report.avgLatencyMs}`,
      ].join("  ")
    );
  }

  // Compact comparison table.
  console.log("\n=== Summary ===");
  const header = ["config", "provider", "rerank", "MRR", "P@5", "R@5", "ms/q"].map((s) => s.padEnd(16)).join("");
  console.log(header);
  console.log("-".repeat(header.length));
  for (const r of reports) {
    console.log(
      [
        r.label.padEnd(16),
        r.embeddingProvider.padEnd(16),
        String(r.rerankUsed).padEnd(16),
        fmt(r.mrr).padEnd(16),
        fmt(r.precisionAt5).padEnd(16),
        fmt(r.recallAt5).padEnd(16),
        String(r.avgLatencyMs).padEnd(16),
      ].join("")
    );
  }

  console.log("\nPer-query details (last run):");
  const last = reports[reports.length - 1];
  for (const q of last.perQuery) {
    console.log(`- RR=${fmt(q.reciprocalRank)} P@5=${fmt(q.precisionAt5)} R@5=${fmt(q.recallAt5)} | ${q.query}`);
    console.log(`  relevant=${q.relevantIds.join(",") || "(none)"}  ranked=${q.rankedIds.join(",")}`);
  }

  // Non-zero exit when the "best" semantic config is clearly broken (guards regressions).
  // We only enforce this when a local+rerank run was requested.
  const semantic = reports.find((r) => r.label === "local+rerank");
  if (semantic && semantic.mrr < 0.5) {
    console.error(`\nFAIL: local+rerank MRR ${fmt(semantic.mrr)} is below the 0.50 sanity threshold.`);
    process.exit(2);
  }
}

main().catch((err) => {
  console.error("RAG eval failed:", err);
  process.exit(1);
});
