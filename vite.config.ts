import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  // GitHub Pages のサブパス（/brutal-filter/）でも動くよう相対パスで出力する
  base: "./",
  build: {
    outDir: "dist",
    sourcemap: false,
    rollupOptions: {
      input: {
        main: "index.html",
        play: "play/index.html",
      },
    },
  },
  server: {
    // Windows でエディタが作る一時ディレクトリを監視すると EBUSY で落ちるため除外する
    watch: {
      ignored: ["**/*.tmpdir/**", "**/*.tmp", "**/.tmp-shots/**"],
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
  },
});
