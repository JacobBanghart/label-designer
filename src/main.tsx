import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./core/registry.ts";
import "./ui/app.css";
import { setLocale } from "./i18n/index.ts";
import { readLocaleChoice, startLocale } from "./i18n/preference.ts";
import { takeSignInReturn } from "./cloud/signIn.ts";
import { installCrashReports } from "./site/crashReports.ts";
import { countPageView } from "./site/usageStats.ts";
import { App } from "./ui/App.tsx";

// Which build this is, for anyone checking what a tab is running.
document.documentElement.dataset.build = __BUILD_ID__;

// First: it puts the editor's own address back, which the rest reads.
const signInReturn = takeSignInReturn();

// Anonymous crash reports, on the official site's build only (docs/telemetry.md).
installCrashReports();

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

// The language's catalog loads before the first render, so nothing flashes
// in English first. It is precached with the rest of the app; if it still
// cannot load, the app opens in English.
const locale = startLocale(readLocaleChoice(), location.search, navigator.languages);
await setLocale(locale).catch(() => setLocale("en"));
countPageView("editor", locale);

createRoot(root).render(
  <StrictMode>
    <App signInReturn={signInReturn} />
  </StrictMode>,
);
