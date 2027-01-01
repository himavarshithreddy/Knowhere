import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react() as any,
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      registerType: "autoUpdate",
      devOptions: {
        enabled: true,
        type: "module"
      },
      includeAssets: ["logo-square.svg", "logo-maskable.svg", "favicon.svg", "knowhere-logo-dark.svg", "knowhere-logo-light.svg", "notification-badge.svg", "push-icon.svg"],
      manifest: {
        name: "Knowhere",
        short_name: "Knowhere",
        description: "Your private second brain — save what matters and remember it when it counts.",
        theme_color: "#090A0D",
        background_color: "#090A0D",
        display: "standalone",
        icons: [
          {
            src: "logo-square.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any"
          },
          {
            src: "logo-maskable.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "maskable"
          },
          {
            src: "pwa-192x192.png",
            sizes: "192x192",
            type: "image/png"
          },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png"
          }
        ]
      }
    })
  ],
  server: {
    port: 5173,
    proxy: {
      "/api": { target: "http://localhost:3000", changeOrigin: true }
    }
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/test/setup.ts",
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary", "html"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/**/*.test.*",
        "src/test/**",
        "src/main.tsx",
        "src/sw.ts",
        "src/vite-env.d.ts",
        "src/lib/firebase.ts",
        "src/components/CustomCursor.tsx",
        "src/components/WorkspaceAmbient.tsx",
        "src/components/landing/CosmicScene.tsx",
        "src/components/landing/KnowledgeGalaxy.tsx",
        "src/components/landing/shaders.ts",
      ],
      thresholds: {
        lines: 85,
        statements: 85,
        branches: 75,
        functions: 85,
      },
    },
  }
});
