import type { ActionResult, Observation } from "./types";
import { createObservation, summarizeObservation } from "./observation";
import type { LLMClient } from "./llm";
import { WarehouseWorld } from "./world";

const MAX_STEPS = 50;

export class WarehouseAgentRunner {
  public constructor(
    private readonly world: WarehouseWorld,
    private readonly llmClient: LLMClient,
  ) {}

  public async run(): Promise<boolean> {
    console.log(`LLM mode: ${this.llmClient.getModeLabel()}`);
    console.log(`Goal: ${this.world.getGoal()}`);
    console.log("Starting agent loop.\n");

    for (let step = 1; step <= MAX_STEPS; step += 1) {
      this.world.incrementStep();
      const observation = createObservation(this.world);
      const response = await this.llmClient.chooseAction(observation);
      const result = this.world.applyAction(response.parsed.action);

      this.logStep(observation, response.parsed.action, response.parsed.reasoning, response.source, result);

      if (result.goalComplete) {
        console.log(`SUCCESS: goal completed in ${step} steps.`);
        return true;
      }
    }

    console.log(`FAILURE: agent did not complete the goal within ${MAX_STEPS} steps.`);
    return false;
  }

  private logStep(
    observation: Observation,
    action: string,
    reasoning: string,
    source: string,
    result: ActionResult,
  ): void {
    console.log(`Step ${observation.step}`);
    console.log(`Observation: ${summarizeObservation(observation)}`);
    console.log(`Action: ${action}`);
    console.log(`Reasoning (${source}): ${reasoning}`);
    console.log(`Result: ${result.success ? "ok" : "rejected"} - ${result.message}`);
    console.log("---");
  }
}