/** @type {import('next').NextConfig} */
const nextConfig = {
  // pdf-parse and pg ship native/worker code that should not be bundled.
  serverExternalPackages: ["pdf-parse", "pdfjs-dist", "@napi-rs/canvas", "pg"],
};
export default nextConfig;
