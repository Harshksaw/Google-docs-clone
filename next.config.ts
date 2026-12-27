import type { NextConfig } from "next";

// cacheComponents (the scaffold default) is off on purpose: every page here depends on
// who is signed in, and with it on, request-time checks such as notFound() run after
// the shell is sent, so a "not yours" document would answer 200 instead of 404.
const nextConfig: NextConfig = {};

export default nextConfig;
