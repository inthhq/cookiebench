import { consentManifest } from "@c15t/tanstack-start/build";
import { backendUrl } from "@cookiebench/fixture-support/backend";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    consentManifest({ backendURL: backendUrl }),
    tanstackStart(),
    react(),
  ],
});
