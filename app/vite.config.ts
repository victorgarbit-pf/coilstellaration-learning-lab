import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Static site: `npm run build` emits app/dist, deployable to any static host.
export default defineConfig({
  base: "./",
  plugins: [react()],
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
