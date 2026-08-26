import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { tanstackRouter } from "@tanstack/router-plugin/vite";

// A couple of files under src/lib use TanStack Start's `createServerFn` for
// code shared with a server that this app no longer runs (we're a plain
// client-side SPA talking to Supabase directly). These three tiny stub
// files/aliases let those imports resolve harmlessly in the browser bundle
// instead of pulling in a real server runtime.
const startStubs = () => ({
  name: "start-virtual-stubs",
  resolveId(id: string) {
    if (
      id.startsWith("tanstack-start-manifest:") ||
      id.startsWith("tanstack-server-fn-manifest:")
    ) {
      return `\0${id}`;
    }
    return null;
  },
  load(id: string) {
    if (id.startsWith("\0tanstack-start-manifest:")) {
      return "export const tsrStartManifest = () => ({ routes: {} });\nexport default { routes: {} };";
    }
    if (id.startsWith("\0tanstack-server-fn-manifest:")) {
      return "export default {};";
    }
    return null;
  },
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const supabaseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL || "";
  const supabaseKey = env.SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || "";

  return {
    // Standard layout: index.html and vite.config.ts both live at the
    // project root. Same config for `vite` (dev) and `vite build` (prod) —
    // no more separate dev/prod code paths to drift out of sync.
    plugins: [
      // Splits each route into its own lazy-loaded chunk, so visiting
      // /auth doesn't pull in the camera/QR scanner, face-verification AI,
      // jsPDF, xlsx, etc. that only the dashboard/admin pages need.
      tanstackRouter({
        target: "react",
        autoCodeSplitting: true,
        routesDirectory: path.resolve(import.meta.dirname, "src/routes"),
        generatedRouteTree: path.resolve(import.meta.dirname, "src/routeTree.gen.ts"),
      }),
      react(),
      tailwindcss(),
      startStubs(),
    ],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "src"),
        "#tanstack-start-entry": path.resolve(import.meta.dirname, "src/start-stub.ts"),
        "#tanstack-router-entry": path.resolve(import.meta.dirname, "src/router-stub.ts"),
        "async_hooks": path.resolve(import.meta.dirname, "src/async_hooks-stub.ts"),
        "node:async_hooks": path.resolve(import.meta.dirname, "src/async_hooks-stub.ts"),
      },
    },
    define: {
      "process.env.SUPABASE_URL": JSON.stringify(supabaseUrl),
      "process.env.SUPABASE_PUBLISHABLE_KEY": JSON.stringify(supabaseKey),
    },
    // Absolute asset paths ("/assets/...") so the app works correctly when
    // a user lands directly on a nested route like /session/<id> (refresh,
    // deep link, or navigating there first) — with a relative "./" base,
    // the browser resolves "./assets/..." against the CURRENT url path
    // (e.g. /session/), not the site root, which 404s every asset. This
    // still works fine for the Capacitor native build: Capacitor serves
    // dist/ as the origin root, so absolute paths resolve correctly there
    // too.
    base: "/",
    optimizeDeps: {
      exclude: [
        "@tanstack/start-server-core",
        "@tanstack/react-start-server",
        "@tanstack/react-start",
      ],
      // TanStack Router's internal store relies on this CJS package.
      // Forcing it into Vite's dev pre-bundle makes esbuild correctly
      // detect its named export — without this, the dev server can throw
      // "does not provide an export named 'useSyncExternalStoreWithSelector'".
      include: ["use-sync-external-store/shim/with-selector"],
    },
    build: {
      outDir: path.resolve(import.meta.dirname, "dist"),
      emptyOutDir: true,
      // No manualChunks override — letting Rollup chunk automatically
      // (combined with the router plugin's code splitting above) means
      // each route's own dependencies only load when that route is
      // actually visited, instead of a ~1.6MB "everything" bundle loading
      // before the login page can even render.
    },
  };
});
