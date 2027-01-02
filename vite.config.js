import { fileURLToPath, URL } from "node:url";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";

import { defineConfig, loadEnv, searchForWorkspaceRoot } from "vite";

import { resolveApiRouting } from "./src/config/api-url.js";

// ---------------------------------------------------------
// Project paths
// ---------------------------------------------------------

const frontendRoot = fileURLToPath(new URL("./", import.meta.url));

const frontendPolicy = fileURLToPath(new URL("./src/auth", import.meta.url));

const backendPolicy = fileURLToPath(
  new URL("../nath-backend/src/auth", import.meta.url),
);

const requiredPolicyFiles = [
  "credential-policy.js",
  "contact-policy.js",
  "login-id.js",
];

function hasPolicyFiles(directory) {
  return requiredPolicyFiles.every((file) =>
    existsSync(resolve(directory, file)),
  );
}

function resolveSharedPolicy() {
  // Prefer the frontend copy for standalone Vercel builds.
  if (hasPolicyFiles(frontendPolicy)) {
    return frontendPolicy;
  }

  // Support the shared backend policy in monorepo builds.
  if (hasPolicyFiles(backendPolicy)) {
    return backendPolicy;
  }

  throw new Error(
    "[NathColor] Required authentication policy files are missing.",
  );
}

// ---------------------------------------------------------
// Approved public assets
// ---------------------------------------------------------

const publicFiles = [
  "brand/LICENSE-Inter.txt",
  "brand/jasmine-mark.svg",
  "brand/jasmine-wordmark.svg",
  "brand/jasmine-wordmark.png",
  "brand/nath-arts.png",

  "jki-dyeing/index.html",
  "jki-dyeing/redirect.js",
  "jki-dyeing/colour-master-template.csv",

  // Retain legacy planner bookmark assets.
  "jki-dyeing/manifest.webmanifest",
  "jki-dyeing/icon.svg",
  "jki-dyeing/icon-180.png",
  "jki-dyeing/icon-512.png",
];

const optionalPublicFiles = ["brand/InterVariable.woff2"];

function approvedPublicFiles() {
  return {
    name: "nathcolor-public-assets",

    apply: "build",

    buildStart() {
      const files = [
        ...publicFiles,
        ...optionalPublicFiles.filter((fileName) =>
          existsSync(resolve(frontendRoot, "public", fileName)),
        ),
      ];

      for (const fileName of files) {
        const filePath = resolve(frontendRoot, "public", fileName);

        if (!existsSync(filePath)) {
          this.error(`[NathColor] Required public asset missing: ${fileName}`);
        }

        const source = readFileSync(filePath);

        if (
          fileName.endsWith(".csv") &&
          source.toString("utf8").trim() !== "Colour,Shade Group"
        ) {
          this.error(
            "The public Colour Master template must contain only its column headings.",
          );
        }

        this.emitFile({
          type: "asset",
          fileName,
          source,
        });
      }
    },
  };
}

// ---------------------------------------------------------
// Isolated Vite dependency caches
// ---------------------------------------------------------

function isTestProcess(mode) {
  return Boolean(
    mode === "test" ||
    process.env.NODE_TEST_CONTEXT ||
    process.env.VITEST ||
    process.env.NODE_ENV === "test" ||
    /[\\/]test[\\/][^\\/]+\.test\.mjs$/.test(process.argv[1] || ""),
  );
}

function resolveCacheDirectory(mode) {
  if (!isTestProcess(mode)) {
    return resolve(frontendRoot, "node_modules/.vite");
  }

  // Tests must never invalidate the active development cache.
  const directory = resolve(
    frontendRoot,
    "node_modules/.vite-test",
    String(process.pid),
  );

  process.once("exit", () => {
    try {
      rmSync(directory, {
        recursive: true,
        force: true,
      });
    } catch {
      // Cache cleanup must not cause test failures.
    }
  });

  return directory;
}

// ---------------------------------------------------------
// Vite configuration
// ---------------------------------------------------------

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, frontendRoot, "");

  const sharedPolicy = resolveSharedPolicy();

  const isDevServer = command === "serve" && !mode.startsWith("production");

  // -------------------------------------------------------
  // API routing
  // -------------------------------------------------------

  const { apiBase, legacyBase } = resolveApiRouting({
    isDevServer,

    apiBase: process.env.VITE_API_BASE_URL ?? env.VITE_API_BASE_URL,

    legacyBase:
      process.env.VITE_LEGACY_API_BASE_URL ?? env.VITE_LEGACY_API_BASE_URL,
  });

  // -------------------------------------------------------
  // Development server settings
  // -------------------------------------------------------

  const port = Number(
    process.env.DEV_SERVER_PORT || env.DEV_SERVER_PORT || 3000,
  );

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("DEV_SERVER_PORT must be a valid TCP port.");
  }

  const proxyTarget =
    process.env.DEV_API_PROXY_TARGET ||
    env.DEV_API_PROXY_TARGET ||
    "http://127.0.0.1:5000";

  let target;

  try {
    target = new URL(proxyTarget);
  } catch {
    throw new Error("DEV_API_PROXY_TARGET must be an absolute http(s) origin.");
  }

  if (
    !["http:", "https:"].includes(target.protocol) ||
    target.username ||
    target.password ||
    target.pathname !== "/" ||
    target.search ||
    target.hash
  ) {
    throw new Error(
      "DEV_API_PROXY_TARGET must be an http(s) origin without path or credentials.",
    );
  }

  if (command === "serve") {
    console.info(`[NathColor] API proxy: /api -> ${target.origin}`);
  }

  // -------------------------------------------------------
  // API proxy error handling
  // -------------------------------------------------------

  let lastProxyErrorAt = 0;

  const proxyOptions = {
    target: target.origin,

    changeOrigin: true,

    configure(proxy) {
      proxy.on("error", (error) => {
        if (
          error.code !== "ECONNREFUSED" ||
          Date.now() - lastProxyErrorAt < 60_000
        ) {
          return;
        }

        lastProxyErrorAt = Date.now();

        console.error(
          `[NathColor] The backend is not running at ${target.origin}. ` +
            "Start it in another terminal: cd nath-backend && npm run dev",
        );
      });
    },
  };

  // -------------------------------------------------------
  // Final configuration
  // -------------------------------------------------------

  return {
    root: frontendRoot,

    define: {
      "import.meta.env.VITE_API_BASE_URL": JSON.stringify(apiBase),

      "import.meta.env.VITE_LEGACY_API_BASE_URL": JSON.stringify(legacyBase),
    },

    plugins: [react(), tailwindcss(), approvedPublicFiles()],

    // Keep test and development dependency caches separate.
    cacheDir: resolveCacheDirectory(mode),

    // Prepare lazy-loaded dependencies before users open
    // QR scanners, charts or Excel-related screens.
    optimizeDeps: {
      include: ["jsqr", "recharts", "xlsx", "fflate"],
    },

    // -----------------------------------------------------
    // Production build
    // -----------------------------------------------------

    build: {
      // Only approved public files may enter the build.
      copyPublicDir: false,
    },

    // -----------------------------------------------------
    // Module resolution
    // -----------------------------------------------------

    resolve: {
      dedupe: ["react", "react-dom", "libphonenumber-js"],

      alias: {
        "@": resolve(frontendRoot, "src"),

        "@credential-policy": resolve(sharedPolicy, "credential-policy.js"),

        "@contact-policy": resolve(sharedPolicy, "contact-policy.js"),

        "@login-id": resolve(sharedPolicy, "login-id.js"),
      },
    },

    // -----------------------------------------------------
    // Local development server
    // -----------------------------------------------------

    server:
      command === "serve"
        ? {
            host:
              process.env.DEV_SERVER_HOST || env.DEV_SERVER_HOST || "0.0.0.0",

            port,

            strictPort: true,

            fs: {
              allow: [
                searchForWorkspaceRoot(frontendRoot),
                frontendRoot,
                sharedPolicy,
              ],
            },

            proxy: {
              "/api": proxyOptions,
              "/health/": proxyOptions,
            },
          }
        : undefined,
  };
});
