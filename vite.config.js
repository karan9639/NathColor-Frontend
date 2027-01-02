import { fileURLToPath, URL } from "node:url";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";

import { defineConfig, loadEnv, searchForWorkspaceRoot } from "vite";

import { resolveApiRouting } from "./src/config/api-url.js";

// =========================================================
// PROJECT PATHS
// =========================================================

const frontendRoot = fileURLToPath(new URL("./", import.meta.url));

const sharedPolicy = resolve(frontendRoot, "src/auth");

const requiredPolicyFiles = [
  "credential-policy.js",
  "contact-policy.js",
  "login-id.js",
];

function validateSharedPolicy() {
  for (const file of requiredPolicyFiles) {
    const filePath = resolve(sharedPolicy, file);

    if (!existsSync(filePath)) {
      throw new Error(
        `[NathColor] Required authentication policy missing: ${filePath}`,
      );
    }
  }
}

// =========================================================
// AUTOMATIC BACKEND SELECTION
// Uses the respective project's vercel.json.
// Development = Vercel backend.
// Production = Railway backend.
// =========================================================

function resolveBackendOrigin() {
  const configPath = resolve(frontendRoot, "vercel.json");

  if (!existsSync(configPath)) {
    throw new Error("[NathColor] vercel.json is missing.");
  }

  const config = JSON.parse(readFileSync(configPath, "utf8"));

  const apiRewrite = config.rewrites?.find(
    (rule) => rule.source === "/api/:path*",
  );

  if (!apiRewrite?.destination) {
    throw new Error(
      "[NathColor] API backend rewrite is missing in vercel.json.",
    );
  }

  let target;

  try {
    target = new URL(apiRewrite.destination);
  } catch {
    throw new Error("[NathColor] Invalid backend URL in vercel.json.");
  }

  if (
    !["http:", "https:"].includes(target.protocol) ||
    target.username ||
    target.password ||
    target.search ||
    target.hash
  ) {
    throw new Error(
      "[NathColor] Backend URL must be a valid HTTP or HTTPS URL.",
    );
  }

  return target.origin;
}

// =========================================================
// APPROVED PUBLIC ASSETS
// =========================================================

const publicFiles = [
  "brand/LICENSE-Inter.txt",
  "brand/jasmine-mark.svg",
  "brand/jasmine-wordmark.svg",
  "brand/jasmine-wordmark.png",
  "brand/nath-arts.png",

  "jki-dyeing/index.html",
  "jki-dyeing/redirect.js",
  "jki-dyeing/colour-master-template.csv",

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
        ...optionalPublicFiles.filter((file) =>
          existsSync(resolve(frontendRoot, "public", file)),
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

// =========================================================
// DEVELOPMENT AND TEST CACHE ISOLATION
// =========================================================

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
      // Cache cleanup must not interrupt tests.
    }
  });

  return directory;
}

// =========================================================
// DEVELOPMENT DEPENDENCY RECOVERY
// =========================================================

function keepPreparedPackages() {
  let lastRestart = 0;
  let restarting = false;

  return {
    name: "nathcolor-prepared-packages",

    apply: "serve",

    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const name = /\/\.vite\/deps\/([^?]+\.js)(?:\?|$)/.exec(
          req.url || "",
        )?.[1];

        const optimized =
          server.environments?.client?.depsOptimizer?.metadata?.optimized || {};

        const prepared = name
          ? Object.values(optimized).find((item) =>
              item.file?.endsWith("/" + name),
            )
          : undefined;

        if (
          !prepared ||
          existsSync(prepared.file) ||
          restarting ||
          Date.now() - lastRestart < 30_000
        ) {
          return next();
        }

        restarting = true;
        lastRestart = Date.now();

        server.config.logger.warn(
          "[NathColor] Prepared dependencies are missing. Restarting dependency optimization.",
        );

        void server
          .restart(true)
          .catch((error) => {
            server.config.logger.error(
              `[NathColor] Dependency recovery failed: ${error.message}`,
            );
          })
          .finally(() => {
            restarting = false;
          });

        next();
      });
    },
  };
}

// =========================================================
// MAIN VITE CONFIGURATION
// =========================================================

export default defineConfig(({ command, mode }) => {
  validateSharedPolicy();

  const env = loadEnv(mode, frontendRoot, "");

  const isDevServer = command === "serve" && !mode.startsWith("production");

  // -------------------------------------------------------
  // API ROUTING
  // -------------------------------------------------------

  const { apiBase, legacyBase } = resolveApiRouting({
    isDevServer,

    apiBase: process.env.VITE_API_BASE_URL ?? env.VITE_API_BASE_URL,

    legacyBase:
      process.env.VITE_LEGACY_API_BASE_URL ?? env.VITE_LEGACY_API_BASE_URL,
  });

  // -------------------------------------------------------
  // FRONTEND PORT
  // -------------------------------------------------------

  const port = Number(
    process.env.DEV_SERVER_PORT || env.DEV_SERVER_PORT || 3000,
  );

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("DEV_SERVER_PORT must be a valid TCP port.");
  }

  // -------------------------------------------------------
  // AUTOMATIC BACKEND ORIGIN
  // -------------------------------------------------------

  const backendOrigin = resolveBackendOrigin();

  if (command === "serve") {
    console.info(`[NathColor] Backend: ${backendOrigin}`);

    console.info(`[NathColor] API proxy: /api -> ${backendOrigin}`);
  }

  // -------------------------------------------------------
  // API PROXY ERROR HANDLING
  // -------------------------------------------------------

  let lastProxyErrorAt = 0;

  const proxyOptions = {
    target: backendOrigin,

    changeOrigin: true,

    secure: true,

    configure(proxy) {
      proxy.on("error", (error, req, res) => {
        const method = String(req?.method || "").toUpperCase();

        const isReadRequest = ["GET", "HEAD", "OPTIONS"].includes(method);

        const outcomeUnknown = !isReadRequest && error.code !== "ECONNREFUSED";

        const code = outcomeUnknown
          ? "DATABASE_OUTCOME_UNKNOWN"
          : "BACKEND_UNAVAILABLE";

        const message = outcomeUnknown
          ? "The connection was interrupted. Verify whether the action was saved before retrying."
          : "The NathColor backend is temporarily unavailable. Please try again shortly.";

        if (
          res &&
          typeof res.writeHead === "function" &&
          !res.headersSent &&
          !res.writableEnded
        ) {
          res.writeHead(503, {
            "Content-Type": "application/json; charset=utf-8",

            "Cache-Control": "no-store",

            "Retry-After": "3",
          });

          res.end(
            JSON.stringify({
              ok: false,
              success: false,
              statusCode: 503,
              code,
              message,
              error: message,
              errors: [],
            }),
          );
        }

        if (Date.now() - lastProxyErrorAt >= 60_000) {
          lastProxyErrorAt = Date.now();

          console.error(
            `[NathColor] Backend proxy error at ${backendOrigin}: ${error.code || error.message}`,
          );
        }
      });
    },
  };

  // =======================================================
  // FINAL CONFIGURATION
  // =======================================================

  return {
    root: frontendRoot,

    define: {
      "import.meta.env.VITE_API_BASE_URL": JSON.stringify(apiBase),

      "import.meta.env.VITE_LEGACY_API_BASE_URL": JSON.stringify(legacyBase),
    },

    plugins: [
      react(),
      tailwindcss(),
      approvedPublicFiles(),
      keepPreparedPackages(),
    ],

    cacheDir: resolveCacheDirectory(mode),

    optimizeDeps: {
      include: ["jsqr", "recharts", "xlsx", "fflate"],
    },

    build: {
      outDir: "dist",

      copyPublicDir: false,
    },

    resolve: {
      dedupe: ["react", "react-dom", "libphonenumber-js"],

      alias: {
        "@": resolve(frontendRoot, "src"),

        "@credential-policy": resolve(sharedPolicy, "credential-policy.js"),

        "@contact-policy": resolve(sharedPolicy, "contact-policy.js"),

        "@login-id": resolve(sharedPolicy, "login-id.js"),
      },
    },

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
