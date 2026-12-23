/**
 * The Feedback button: PostHog's survey, on a build that names one
 * (SITE_SURVEY), and a GitHub issue everywhere else.
 *
 * PostHog's script is third-party code, so it is kept to this one job. It
 * loads only when someone presses Feedback, with everything else it can do
 * (page views, click capture, recordings, cookies) turned off. What it does
 * send goes through surveyEvent() first: by default its events carry the
 * page's address, and a #label= link holds a whole label.
 */

import { POSTHOG_API, POSTHOG_ASSETS } from "./buildFlags.ts";
import { sessionId } from "./telemetry.ts";
import { countAction } from "./usageStats.ts";

/** Whether Feedback opens the survey here rather than on GitHub. */
export const HAS_SURVEY = __SURVEY__ !== null;

const LOAD_TIMEOUT_MS = 10_000;

export interface PostHogEvent {
  event: string;
  properties?: Record<string, unknown>;
  [key: string]: unknown;
}

/** Besides the $survey_ ones: what PostHog needs to file the event, and no person profile. */
const KEPT = new Set(["token", "distinct_id", "$process_person_profile", "$lib", "$insert_id"]);

/**
 * PostHog's event for a sent answer, cut down to the answer. Null for every
 * other event: opening the form or closing it unsent sends PostHog nothing.
 */
export function surveyEvent(event: PostHogEvent | null): PostHogEvent | null {
  if (event?.event !== "survey sent") return null;
  const properties: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(event.properties ?? {})) {
    if (key.startsWith("$survey_") || KEPT.has(key)) properties[key] = value;
  }
  return {
    uuid: event.uuid,
    timestamp: event.timestamp,
    event: event.event,
    properties: { ...properties, $process_person_profile: false, $geoip_disable: true },
  };
}

interface PostHog {
  onSurveysLoaded: (
    callback: (surveys: { id: string }[], context?: { isLoaded: boolean }) => void,
  ) => unknown;
  displaySurvey: (id: string, options: Record<string, unknown>) => void;
}

let ready: Promise<PostHog> | null = null;

/** Loads PostHog's script and waits for the survey. Rejects when offline or blocked. */
function loadSurvey(key: string, id: string): Promise<PostHog> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("survey timed out")), LOAD_TIMEOUT_MS);
    const fail = (why: string) => {
      clearTimeout(timer);
      reject(new Error(why));
    };
    const config = {
      api_host: POSTHOG_API,
      persistence: "memory",
      person_profiles: "never",
      bootstrap: { distinctID: sessionId() },
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      capture_exceptions: false,
      capture_performance: false,
      capture_heatmaps: false,
      capture_dead_clicks: false,
      disable_session_recording: true,
      disable_surveys_automatic_display: true,
      disable_web_experiments: true,
      advanced_disable_feature_flags: true,
      save_referrer: false,
      save_campaign_params: false,
      before_send: surveyEvent,
      loaded: (posthog: PostHog) => {
        posthog.onSurveysLoaded((surveys, context) => {
          if (context?.isLoaded === false || !surveys.some((survey) => survey.id === id)) {
            fail("survey not found");
            return;
          }
          clearTimeout(timer);
          resolve(posthog);
        });
      },
    };
    // The shape PostHog's own snippet leaves for its script to pick up.
    const queue = Object.assign([], { _i: [[key, config, "posthog"]], __SV: 1 });
    (window as unknown as { posthog: unknown }).posthog = queue;
    const script = document.createElement("script");
    script.src = `${POSTHOG_ASSETS}/static/array.js`;
    script.crossOrigin = "anonymous";
    script.onerror = () => {
      script.remove();
      fail("survey script blocked");
    };
    document.head.append(script);
  });
}

/**
 * Keys typed into the survey stay there. It lives in a shadow root, so the
 * editor's window-level shortcuts can't tell they come from a text box: a "t"
 * in an answer would start the text tool, and Backspace delete an element.
 */
function keepKeys(): void {
  for (const host of document.querySelectorAll('[class*="PostHogSurvey"]')) {
    host.addEventListener("keydown", (event) => event.stopPropagation());
  }
}

/** Opens the survey. False when it can't be: no survey in this build, offline, or blocked. */
export async function openFeedback(): Promise<boolean> {
  countAction("feedback_opened");
  if (!__SURVEY__) return false;
  try {
    ready ??= loadSurvey(__SURVEY__.key, __SURVEY__.id);
    const posthog = await ready;
    posthog.displaySurvey(__SURVEY__.id, {
      displayType: "popover",
      ignoreConditions: true,
      ignoreDelay: true,
    });
    keepKeys();
    return true;
  } catch {
    ready = null;
    return false;
  }
}
