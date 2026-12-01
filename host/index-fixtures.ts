/** Shared fixtures for the site worker tests (index*.test.ts). */
export const PAGE = `<!doctype html><html><head><title>phux</title></head>
<body><main><h1>phux</h1><p>you and your agents share the same terminals</p></main></body></html>`;

export function assetsOf(body: string, contentType = "text/html") {
  return {
    ASSETS: {
      fetch: async () =>
        new Response(body, { headers: { "content-type": contentType } }),
    },
  };
}
