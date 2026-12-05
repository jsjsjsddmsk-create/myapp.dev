MARAWAN DUMP — CLOUDFLARE PAGES BUILD

The original index.html design is copied unchanged to public/index.html.
The Node HTTP server was replaced with Cloudflare Pages Functions at functions/api/[[path]].js.

DEPLOY (GitHub or local Wrangler):
1) Upload the entire project folder to a GitHub repository.
2) In Cloudflare Dashboard open Workers & Pages > Create > Pages > Connect to Git.
3) Select this repository. Framework preset: None. Build command: npm install.
4) Build output directory: public
5) Ensure functions/ is at the repository root (same level as public/).
6) Deploy. The site receives a free *.pages.dev address.

For local testing: npm install, then npm run dev.
For deployment from a terminal: npm install, then npm run deploy.

IMPORTANT LIMITS:
- This is a Cloudflare Workers runtime adaptation, not a full Node.js server.
- DNS/net checks and Node HTTP/static-file serving were removed; Cloudflare Pages serves public/index.html and Functions handle /api/*.
- Some Node APIs are supplied by the nodejs_compat flag.
- Cloudflare Free plan has CPU, memory, request and bundle-size limits. A multi-page scan/ZIP or Prettier formatting may hit limits for large inputs/sites.
- This tool only snapshots publicly accessible front-end resources and statically analyzes source; it does not execute submitted code or retrieve private server-side code.
