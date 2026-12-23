import { describe, expect, it } from "vite-plus/test";

import { HAS_SURVEY, openFeedback, surveyEvent } from "./feedback.ts";

/** What PostHog's script makes of a sent answer, shortened. */
const SENT = {
  uuid: "u",
  timestamp: "2026-12-23T00:00:00Z",
  event: "survey sent",
  properties: {
    token: "phc_x",
    distinct_id: "0123456789abcdef",
    $survey_id: "s",
    $survey_response_q: "More sizes",
    $current_url: "https://nobslabels.com/app#label=SECRET",
    $session_entry_url: "https://nobslabels.com/app#label=SECRET",
    $referrer: "https://example.com/private",
    $raw_user_agent: "Mozilla/5.0",
    $screen_width: 1920,
    title: "Ada's label",
  },
  $set: { $initial_current_url: "https://nobslabels.com/app#label=SECRET" },
};

describe("the feedback survey", () => {
  it("sends the answer, and nothing about the page, the browser or the label", () => {
    const sent = surveyEvent(SENT)!;
    expect(sent.properties).toEqual({
      token: "phc_x",
      distinct_id: "0123456789abcdef",
      $survey_id: "s",
      $survey_response_q: "More sizes",
      $process_person_profile: false,
      $geoip_disable: true,
    });
    expect(JSON.stringify(sent)).not.toMatch(/SECRET|private|Mozilla|Ada/);
  });

  it("drops every other event PostHog's script would send", () => {
    for (const event of ["survey shown", "survey dismissed", "$pageview", "$autocapture"]) {
      expect(surveyEvent({ ...SENT, event }), event).toBeNull();
    }
    expect(surveyEvent(null)).toBeNull();
  });

  it("is not in a build without SITE_SURVEY, which this is", async () => {
    expect(HAS_SURVEY).toBe(false);
    expect(await openFeedback()).toBe(false);
  });
});
