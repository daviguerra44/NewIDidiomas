import handler from "vinext/server/fetch-handler";
import { runWithConnectorBinding } from "../lib/connector-context";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";

// The local Worker can receive an HTTP URL after Codespaces terminates HTTPS.
function codespacesRequest(request: Request, previewOrigin?: string) {
  if (!previewOrigin || request.headers.get('origin') !== previewOrigin) return request;
  const url = new URL(request.url);
  const preview = new URL(previewOrigin);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', preview.hostname].includes(url.hostname)) return request;

  url.protocol = preview.protocol;
  url.hostname = preview.hostname;
  url.port = preview.port;
  return new Request(url, request);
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
    return runWithConnectorBinding(binding, () => handler.fetch(codespacesRequest(request, env.MYID_CODESPACES_ORIGIN), env, ctx));
  },
};

export default worker;
