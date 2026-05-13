import { expect, test } from "bun:test";
import { formatSlackMessage } from "../src/slack";

test("format slack message", () => {
  const msg = formatSlackMessage("Hello Agent");
  expect(msg).toContain("[ConferAnts]");
});
