import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        sidepanel: "sidepanel.html",
        background: "src/background.ts",
        bridge: "src/content/bridge.ts",
        panel: "src/content/panel.ts",
      },
      output: { entryFileNames: "[name].js" },
    },
  },
});
