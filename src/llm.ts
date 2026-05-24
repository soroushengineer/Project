import type { Observation, Position, LLMResponse, Direction, ActionName } from "./types";
import { parseChosenAction, safeParseChosenAction } from "./actions";
import { GRID_SIZE, WALL_COORDINATES } from "./world";

export interface LLMClient {
  chooseAction(observation: Observation): Promise<LLMResponse>;
  getModeLabel(): string;
}

function buildSystemPrompt(): string {
  return [
    "You are a warehouse robot planner.",
    "Return only valid JSON with keys action and reasoning.",
    "The action must be exactly one of: move_forward, turn_left, turn_right, look, pick_up, drop.",
    "The reasoning must be a short sentence.",
    "Do not include markdown, explanations, or extra text.",
  ].join(" ");
}

function buildUserPrompt(observation: Observation): string {
  return [
    "Given this observation, choose the single best next action as JSON.",
    JSON.stringify(observation, null, 2),
  ].join("\n\n");
}

function extractTextFromOpenAIResponse(payload: unknown): string | null {
  const response = payload as {
    output?: Array<{
      content?: Array<{ type?: string; text?: string }>;
    }>;
  };

  const text = response.output
    ?.flatMap((item) => item.content ?? [])
    .find((item) => item.type === "output_text" || typeof item.text === "string")?.text;

  return text ?? null;
}

function extractTextFromAnthropicResponse(payload: unknown): string | null {
  const response = payload as {
    content?: Array<{ type?: string; text?: string }>;
  };

  const text = response.content?.find((item) => item.type === "text" && typeof item.text === "string")?.text;
  return text ?? null;
}

function directionIndex(direction: Direction): number {
  switch (direction) {
    case "north":
      return 0;
    case "east":
      return 1;
    case "south":
      return 2;
    case "west":
      return 3;
  }
}

function rotateToward(current: Direction, target: Direction): ActionName {
  const delta = (directionIndex(target) - directionIndex(current) + 4) % 4;
  if (delta === 0) {
    return "move_forward";
  }

  if (delta === 1) {
    return "turn_right";
  }

  if (delta === 3) {
    return "turn_left";
  }

  return "turn_right";
}

const WALL_SET = new Set<string>(WALL_COORDINATES.map((position) => `${position.x},${position.y}`));

function positionKey(position: Position): string {
  return `${position.x},${position.y}`;
}

function isWalkable(position: Position): boolean {
  return (
    position.x >= 0 &&
    position.x < GRID_SIZE &&
    position.y >= 0 &&
    position.y < GRID_SIZE &&
    !WALL_SET.has(positionKey(position))
  );
}

function getNeighbors(position: Position): Array<{ position: Position; direction: Direction }> {
  const candidates: Array<{ position: Position; direction: Direction }> = [
    { position: { x: position.x, y: position.y - 1 }, direction: "north" },
    { position: { x: position.x + 1, y: position.y }, direction: "east" },
    { position: { x: position.x, y: position.y + 1 }, direction: "south" },
    { position: { x: position.x - 1, y: position.y }, direction: "west" },
  ];

  return candidates.filter((candidate) => isWalkable(candidate.position));
}

function findNextStep(from: Position, to: Position): Direction | null {
  if (positionKey(from) === positionKey(to)) {
    return null;
  }

  const queue: Position[] = [from];
  const visited = new Set<string>([positionKey(from)]);
  const parents = new Map<string, { previous: string; direction: Direction }>();

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) {
      break;
    }

    if (positionKey(current) === positionKey(to)) {
      break;
    }

    for (const neighbor of getNeighbors(current)) {
      const neighborKey = positionKey(neighbor.position);
      if (visited.has(neighborKey)) {
        continue;
      }

      visited.add(neighborKey);
      parents.set(neighborKey, { previous: positionKey(current), direction: neighbor.direction });
      queue.push(neighbor.position);
    }
  }

  const targetKey = positionKey(to);
  if (!parents.has(targetKey)) {
    return null;
  }

  let currentKey = targetKey;
  while (parents.get(currentKey)?.previous !== positionKey(from)) {
    const parent = parents.get(currentKey);
    if (!parent) {
      return null;
    }

    currentKey = parent.previous;
  }

  return parents.get(currentKey)?.direction ?? parents.get(targetKey)?.direction ?? null;
}

function buildFallbackAction(reasoning: string): LLMResponse {
  const parsed = parseChosenAction(JSON.stringify({ action: "look", reasoning }));
  return {
    raw: JSON.stringify(parsed),
    parsed,
    source: "fallback",
  };
}

class MockLLMClient implements LLMClient {
  public getModeLabel(): string {
    return "mock";
  }

  public async chooseAction(observation: Observation): Promise<LLMResponse> {
    const currentPosition = observation.agent.position;
    const hasCrate = observation.agent.inventory === "red_crate";
    const target = hasCrate ? observation.knownObjects.loadingZone : observation.knownObjects.redCrate;

    if (!target) {
      return buildFallbackAction("I cannot see the target, so I will look again.");
    }

    if (!hasCrate && currentPosition.x === target.x && currentPosition.y === target.y) {
      const parsed = parseChosenAction(JSON.stringify({
        action: "pick_up",
        reasoning: "I am on the crate, so I should pick it up.",
      }));
      return { raw: JSON.stringify(parsed), parsed, source: "mock" };
    }

    if (hasCrate && currentPosition.x === target.x && currentPosition.y === target.y) {
      const parsed = parseChosenAction(JSON.stringify({
        action: "drop",
        reasoning: "I reached the loading zone, so I should drop the crate.",
      }));
      return { raw: JSON.stringify(parsed), parsed, source: "mock" };
    }

    const desiredDirection = findNextStep(currentPosition, target);
    if (!desiredDirection) {
      return buildFallbackAction("I cannot find a safe path to the target, so I will look again.");
    }

    const action = rotateToward(observation.agent.direction, desiredDirection);

    const parsed = parseChosenAction(JSON.stringify({
      action,
      reasoning:
        action === "move_forward"
          ? "Moving one cell closer to the current target."
          : `Turning to face ${desiredDirection} before moving.`,
    }));

    return {
      raw: JSON.stringify(parsed),
      parsed,
      source: "mock",
    };
  }
}

abstract class APIBasedLLMClient implements LLMClient {
  public abstract getModeLabel(): string;

  protected abstract callModel(observation: Observation): Promise<string>;

  public async chooseAction(observation: Observation): Promise<LLMResponse> {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        const raw = await this.callModel(observation);
        const parsed = safeParseChosenAction(raw);
        if (parsed) {
          return {
            raw,
            parsed,
            source: this.getModeLabel() as "openai" | "anthropic",
          };
        }
      } catch {
        continue;
      }
    }

    return buildFallbackAction("The model response was invalid, so I will look to gather a safe observation.");
  }

  protected buildMessages(observation: Observation): { system: string; user: string } {
    return {
      system: buildSystemPrompt(),
      user: buildUserPrompt(observation),
    };
  }
}

class OpenAIClient extends APIBasedLLMClient {
  public constructor(
    private readonly apiKey: string,
    private readonly model: string,
  ) {
    super();
  }

  public getModeLabel(): string {
    return "openai";
  }

  protected async callModel(observation: Observation): Promise<string> {
    const messages = this.buildMessages(observation);
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        input: [
          { role: "system", content: [{ type: "input_text", text: messages.system }] },
          { role: "user", content: [{ type: "input_text", text: messages.user }] },
        ],
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenAI request failed with status ${response.status}`);
    }

    const payload = (await response.json()) as unknown;
    const text = extractTextFromOpenAIResponse(payload);

    if (!text) {
      throw new Error("OpenAI response did not contain text output.");
    }

    return text.trim();
  }
}

class AnthropicClient extends APIBasedLLMClient {
  public constructor(
    private readonly apiKey: string,
    private readonly model: string,
  ) {
    super();
  }

  public getModeLabel(): string {
    return "anthropic";
  }

  protected async callModel(observation: Observation): Promise<string> {
    const messages = this.buildMessages(observation);
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: 200,
        system: messages.system,
        messages: [{ role: "user", content: messages.user }],
      }),
    });

    if (!response.ok) {
      throw new Error(`Anthropic request failed with status ${response.status}`);
    }

    const payload = (await response.json()) as unknown;
    const text = extractTextFromAnthropicResponse(payload);

    if (!text) {
      throw new Error("Anthropic response did not contain text output.");
    }

    return text.trim();
  }
}

export function createLLMClient(): LLMClient {
  const openAiApiKey = process.env.OPENAI_API_KEY?.trim();
  const anthropicApiKey = process.env.ANTHROPIC_API_KEY?.trim();

  if (openAiApiKey) {
    return new OpenAIClient(openAiApiKey, process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini");
  }

  if (anthropicApiKey) {
    return new AnthropicClient(anthropicApiKey, process.env.ANTHROPIC_MODEL?.trim() || "claude-3-5-haiku-latest");
  }

  return new MockLLMClient();
}