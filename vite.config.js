import { defineConfig } from "vite";

export default defineConfig({
  base: process.env.VITE_BASE ?? "/",
  server: {
    allowedHosts: [".trycloudflare.com", "localhost", "127.0.0.1"],
  },
  preview: {
    allowedHosts: [".trycloudflare.com", "localhost", "127.0.0.1"],
  },
});
