function trustedPreviewOrigin(request: Request, configuredOrigin?: string, codespacesOrigin?: string) {
  const origin = request.headers.get('origin');
  if (!origin) return;
  if (origin === codespacesOrigin) return origin;
  if (configuredOrigin) {
    try {
      const configured = new URL(configuredOrigin);
      if (configured.protocol === 'https:' && configured.origin === origin) return origin;
    } catch {}
  }

  // In Codespaces, a browser can verify same-origin even when the tunnel
  // presents an internal host to the Worker.
  if (!codespacesOrigin || request.headers.get('sec-fetch-site') !== 'same-origin') return;
  try {
    const candidate = new URL(origin);
    if (candidate.protocol !== 'https:' || candidate.origin !== origin) return;
    const internal = new URL(request.url);

    // Wrangler can replace the forwarded hostname in Origin with localhost
    // while preserving the browser's HTTPS scheme.
    if (internal.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(internal.hostname) &&
        candidate.hostname === internal.hostname && candidate.port === internal.port &&
        request.headers.get('x-forwarded-proto') === 'https') return origin;

    const hostname = new URL(codespacesOrigin).hostname;
    const domain = hostname.slice(hostname.indexOf('.') + 1);
    if (candidate.hostname.endsWith('.' + domain)) return origin;
  } catch {}
}

export function requestForMyID(request: Request, previewOrigin?: string, codespacesOrigin?: string) {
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
  const trustedOrigin = trustedPreviewOrigin(request, previewOrigin, codespacesOrigin);
  if (trustedOrigin && url.origin !== trustedOrigin) {
    const preview = new URL(trustedOrigin);
    url.protocol = preview.protocol;
    url.hostname = preview.hostname;
    url.port = preview.port;
  }
  return url.href === original ? request : new Request(url, request);
}
