import { consentManifest } from "@inth/tanstack-start/build";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    consentManifest({ projectUrl: "https://benchmarks-inth.inth.app" }),
    tanstackStart(),
    react(),
  ],
});
