import { expect, test, beforeAll } from "bun:test";
import { initDb, insertConference, getConference } from "../src/db";

beforeAll(() => {
  initDb(":memory:");
});

test("insert and retrieve conference", () => {
  const id = insertConference("slack_thread_123");
  const conf = getConference(id);
  expect(conf.slack_thread_id).toBe("slack_thread_123");
});
