import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// GitHub Pages serves a project site from
// https://<username>.github.io/<repo-name>/ — not from the domain root — so
// asset URLs need to be relative rather than absolute. Using "./" here means
// this works no matter what you name the repo, with no editing required.
export default defineConfig({
  base: "./",
  plugins: [react()],
});
