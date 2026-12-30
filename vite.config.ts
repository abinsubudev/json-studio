import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// GitHub Pages serves the docs folder from /json-studio/, so every path has to be relative.
export default defineConfig({
    base: "./",
    plugins: [react()],
    build: { outDir: "docs", chunkSizeWarningLimit: 700 },
});
