import dotenv from "dotenv";

import { WarehouseAgentRunner } from "./agent";
import { createLLMClient } from "./llm";
import { WarehouseWorld } from "./world";

dotenv.config();

async function main(): Promise<void> {
  const world = new WarehouseWorld();
  const llmClient = createLLMClient();
  const runner = new WarehouseAgentRunner(world, llmClient);
  const success = await runner.run();

  process.exitCode = success ? 0 : 1;
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.stack || error.message : String(error);
  console.error("Fatal error:", message);
  process.exitCode = 1;
});