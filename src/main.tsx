import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "./components/ui/tooltip";
import { AuthProvider } from "./components/auth/auth-provider";
import { Toaster } from "./components/ui/sonner";
import { authClient } from "./lib/auth";

import App from "./App";

import "./index.css";
import "./tailwind.css";

const queryClient = new QueryClient();

function AuthLink({
  href,
  children,
  ...props
}: React.ComponentPropsWithoutRef<"a"> & { to?: string }) {
  const { to: _to, ...anchorProps } = props;

  return (
    <a href={href} {...anchorProps}>
      {children}
    </a>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider
          authClient={authClient}
          Link={AuthLink}
          navigate={({ to, replace }) => {
            const target = new URL(to, window.location.origin);

            if (target.origin !== window.location.origin) {
              return;
            }

            if (replace) {
              window.location.replace(target.href);
            } else {
              window.location.assign(target.href);
            }
          }}
          emailAndPassword={{
            requireEmailVerification: false,
          }}
          redirectTo="/"
        >
          <App />
          <Toaster />
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  </StrictMode>
);