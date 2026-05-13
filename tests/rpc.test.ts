import { expect, test } from "bun:test";
import { handleRpcRequest } from "../src/rpc";

test("handle initialize request", () => {
  const req = { jsonrpc: "2.0", id: 1, method: "initialize", params: {} };
  const res = handleRpcRequest(req);
  expect(res.id).toBe(1);
  expect(res.result).toBeDefined();
});
