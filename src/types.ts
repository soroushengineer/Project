export type Direction = "north" | "east" | "south" | "west";

export type InventoryItem = "red_crate" | null;

export type ActionName =
  | "move_forward"
  | "turn_left"
  | "turn_right"
  | "look"
  | "pick_up"
  | "drop";

export type CellContent = "empty" | "wall" | "agent" | "red_crate" | "loading_zone";

export interface Position {
  x: number;
  y: number;
}

export interface AgentState {
  position: Position;
  direction: Direction;
  inventory: InventoryItem;
}

export interface ChosenAction {
  action: ActionName;
  reasoning: string;
}

export interface RelativeCellObservation {
  relative: string;
  position: Position;
  contents: CellContent[];
}

export interface Observation {
  step: number;
  goal: string;
  agent: AgentState;
  visibleCells: RelativeCellObservation[];
  knownObjects: {
    redCrate: Position | null;
    loadingZone: Position;
  };
  validActions: ActionName[];
}

export interface ActionResult {
  success: boolean;
  message: string;
  stateChanged: boolean;
  goalComplete: boolean;
}

export interface LLMResponse {
  raw: string;
  parsed: ChosenAction;
  source: "mock" | "openai" | "anthropic" | "fallback";
}

export interface WorldObjectLocations {
  redCrate: Position | null;
  loadingZone: Position;
}

export interface WorldSnapshot {
  step: number;
  agent: AgentState;
  objects: WorldObjectLocations;
  goalComplete: boolean;
}