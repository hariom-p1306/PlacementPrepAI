import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // reactCompiler: true,
  // Local ONNX semantic embeddings use native Node addons; keep them external
  // so Turbopack/webpack does not try to bundle .node binaries.
  serverExternalPackages: [
    "@huggingface/transformers",
    "onnxruntime-node",
    "sharp",
  ],
};

export default nextConfig;
