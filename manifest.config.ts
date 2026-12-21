import { defineManifest } from "@crxjs/vite-plugin";
import pkg from "./package.json" with { type: "json" };

export default defineManifest({
  manifest_version: 3,
  name: "Dawg Plan",
  description:
    "Shows average GPA, RateMyProfessor ratings, and instructor links next to classes in UW MyPlan.",
  version: pkg.version,
  background: {
    service_worker: "src/background/index.ts",
    type: "module",
  },
  content_scripts: [
    {
      matches: ["https://myplan.uw.edu/*"],
      js: ["src/content/index.ts"],
      run_at: "document_idle",
    },
  ],
  action: {
    default_title: "Dawg Plan",
    default_popup: "src/popup/index.html",
  },
  permissions: ["storage"],
  host_permissions: [
    "https://www.ratemyprofessors.com/graphql",
    "https://dawgpath.uw.edu/api/*",
    "https://course-app-api.planning.sis.uw.edu/api/courses/*",
  ],
});
