export function handleRpcRequest(req: any): any {
  if (req.method === "initialize") {
    return {
      jsonrpc: "2.0",
      id: req.id,
      result: { capabilities: {} }
    };
  }
  return { jsonrpc: "2.0", id: req.id, error: { code: -32601, message: "Method not found" } };
}
