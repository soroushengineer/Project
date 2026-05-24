import { z } from "zod";

import type { ActionName, ChosenAction } from "./types";

export const VALID_ACTIONS = [
  "move_forward",
  "turn_left",
  "turn_right",
  "look",
  "pick_up",
  "drop",
] as const satisfies readonly ActionName[];

export const actionSchema = z.object({
  action: z.enum(VALID_ACTIONS),
  reasoning: z.string().trim().min(1).max(240),
});

export function parseChosenAction(raw: string): ChosenAction {
  const parsedJson = JSON.parse(raw);
  return actionSchema.parse(parsedJson);
}

export function safeParseChosenAction(raw: string): ChosenAction | null {
  try {
    return parseChosenAction(raw);
  } catch {
    return null;
  }
}