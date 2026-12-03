import handler from "vinext/server/fetch-handler";
import { runWithConnectorBinding } from "../lib/connector-context";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";

function requestForMyID(request: Request, previewOrigin?: string) {
  const url = new URL(request.url);
  const original = url.href;

  // Older dashboards and saved file links still use these paths.
  if (/^\/api\/myedi(?:\/|$)/.test(url.pathname)) {
    url.pathname = url.pathname.replace('/api/myedi', '/api/myid');
  } else if (/^\/api\/academy(?:\/|$)/.test(url.pathname)) {
    url.pathname = '/api/myid' + url.pathname.slice('/api'.length);
  } else if (url.pathname === '/academico') {
    url.pathname = '/my-id';
  }

  // Codespaces can forward the public HTTPS address to an internal URL.
  if (previewOrigin && request.headers.get('origin') === previewOrigin && url.origin !== previewOrigin) {
    const preview = new URL(previewOrigin);
    url.protocol = preview.protocol;
    url.hostname = preview.hostname;
    url.port = preview.port;
  }
  return url.href === original ? request : new Request(url, request);
}

const worker = {
  fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>) {
    let binding = ctx.props?.CONNECTORS;
    // Local preview emulates the same request-scoped capability. This branch and
    // the auxiliary service binding are absent from production builds.
    if (import.meta.env.DEV && !binding && env.CONNECTORS) {
      const preview = env.CONNECTORS;
      const expiresAt = Date.now() + 60_000;
      binding = {
        async getContext() {
          if (Date.now() >= expiresAt) return { status: "request_context_expired" };
          return preview.getContext?.() ?? { status: "binding_unavailable" };
        },
        async invoke(connectorId, actionName, args) {
          if (Date.now() >= expiresAt) {
            return { status: "request_context_expired", message: "This request has expired. Please try again." };
          }
          return preview.invoke(connectorId, actionName, args);
        },
      };
    }
    return runWithConnectorBinding(binding, () => handler.fetch(requestForMyID(request, env.MYID_CODESPACES_ORIGIN), env, ctx));
  },
};

export default worker;
