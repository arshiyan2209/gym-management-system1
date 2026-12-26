import { installMonitor, monitor } from "./monitor";
import { Connectivity } from "./Connectivity";
import { StrictMode, lazy, Suspense, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  createBrowserRouter,
  RouterProvider,
  Outlet,
  useLocation,
  Link,
} from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@fontsource-variable/inter/index.css";
import "./theme.css";
import { Loading, ErrorState, Empty, Button } from "@/ui";
import { modules } from "./modules";
import { readPublicConfig } from "./config";
const Landing = lazy(() => import("@/features/public/Landing"));
const Workspace = lazy(() => import("@/features/dashboard/Workspace"));
const Private = lazy(() => import("@/features/auth/Private"));
const Account = lazy(() => import("@/features/auth/Account"));
const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30000, retry: 1 } },
});
readPublicConfig(import.meta.env);
function Root() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView();
    } else {
      window.scrollTo(0, 0);
      document.getElementById("content")?.focus({ preventScroll: true });
    }
  }, [pathname, hash]);
  return (
    <>
      <a href="#content" className="skip">
        Skip to content
      </a>
      <Suspense fallback={<Loading />}>
        <Outlet />
      </Suspense>
    </>
  );
}
const account = [
  "login",
  "register",
  "forgot-password",
  "reset-password",
  "invite",
  "callback",
];
const routes = modules.map((mod) => ({
  path: "demo/" + mod[0],
  element: <Workspace module={mod} />,
}));
const router = createBrowserRouter([
  {
    path: "/",
    element: <Root />,
    errorElement: <ErrorState />,
    children: [
      { index: true, element: <Landing /> },
      ...account.flatMap((name) =>
        [name, "auth/" + name].map((path) => ({
          path,
          element: <Account key={name} mode={name} />,
        })),
      ),
      ...routes,
      ...[
        "platform",
        "billing",
        "onboard",
        "profile",
        "dashboard",
        "select",
        "g/:gymId/b/:branchId/*",
        "g/:gymId/*",
        ...modules
          .map((m) => m[0])
          .filter((p) => !["dashboard", "select"].includes(p)),
      ].map((path) => ({ path, element: <Private /> })),
      {
        path: "*",
        element: (
          <main id="content" tabIndex={-1}>
            <Empty title="Page not found">
              <Button asChild>
                <Link to="/">Return home</Link>
              </Button>
            </Empty>
          </main>
        ),
      },
    ],
  },
]);
if (import.meta.env.PROD) installMonitor();
createRoot(
  document.getElementById("root")!,
  import.meta.env.PROD
    ? {
        onCaughtError: () => monitor("render"),
        onUncaughtError: () => monitor("render"),
        onRecoverableError: () => monitor("render"),
      }
    : undefined,
).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Connectivity />
      <div id="workspace-root" style={{ display: "contents" }}>
        <RouterProvider router={router} />
      </div>
    </QueryClientProvider>
  </StrictMode>,
);
