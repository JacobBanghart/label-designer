import { describe, expect, it } from "vite-plus/test";

import { messageTags, richParts } from "./rich.ts";

describe("richParts", () => {
  it("splits a message into text and tagged chunks", () => {
    expect(richParts("Read the <link>guide</link> first, <b>now</b>.")).toEqual([
      "Read the ",
      { tag: "link", text: "guide" },
      " first, ",
      { tag: "b", text: "now" },
      ".",
    ]);
  });

  it("leaves a message without tags whole", () => {
    expect(richParts("1 < 2 > 0")).toEqual(["1 < 2 > 0"]);
  });

  it("lists the tags", () => {
    expect(messageTags("<b>x</b> and <link>y</link>")).toEqual(["b", "link"]);
  });
});
