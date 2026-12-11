const config = {
  output: "standalone",
  async rewrites() {
    const backend = process.env.BACKEND_URL || "http://127.0.0.1:8000";
    return [{
      // An array of rewrites is evaluated before dynamic route handlers.
      source: "/api/:path((?!analyses/[^/]+/documents(?:/|$)).*)",
      destination: backend + "/api/:path",
    }];
  },
};

export default config;
