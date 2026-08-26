import { createRoot } from "react-dom/client";
import { memo } from "react";
import { QueryClient } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import "./styles.css";

const queryClient = new QueryClient();

const router = createRouter({
  routeTree,
  context: { queryClient },
  scrollRestoration: false,
  defaultPreloadStaleTime: 0,
});

// Memoize the RouterProvider to prevent unnecessary re-renders
const MemoizedRouterProvider = memo(RouterProvider);

createRoot(document.getElementById("root")!).render(
  <MemoizedRouterProvider router={router} />
);