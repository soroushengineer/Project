import { VALID_ACTIONS } from "./actions";
import type { Observation, RelativeCellObservation, Position } from "./types";
import { WarehouseWorld } from "./world";

const RELATIVE_OFFSETS: Array<{ relative: string; offset: Position }> = [
  { relative: "current", offset: { x: 0, y: 0 } },
  { relative: "front", offset: { x: 0, y: -1 } },
  { relative: "front_right", offset: { x: 1, y: -1 } },
  { relative: "right", offset: { x: 1, y: 0 } },
  { relative: "back_right", offset: { x: 1, y: 1 } },
  { relative: "back", offset: { x: 0, y: 1 } },
  { relative: "back_left", offset: { x: -1, y: 1 } },
  { relative: "left", offset: { x: -1, y: 0 } },
  { relative: "front_left", offset: { x: -1, y: -1 } },
];

function rotateOffset(offset: Position, direction: Observation["agent"]["direction"]): Position {
  switch (direction) {
    case "north":
      return { ...offset };
    case "east":
      return { x: -offset.y, y: offset.x };
    case "south":
      return { x: -offset.x, y: -offset.y };
    case "west":
      return { x: offset.y, y: -offset.x };
  }
}

function buildVisibleCells(world: WarehouseWorld): RelativeCellObservation[] {
  const agent = world.getAgentState();

  return RELATIVE_OFFSETS.map(({ relative, offset }) => {
    const rotatedOffset = rotateOffset(offset, agent.direction);
    const position = {
      x: agent.position.x + rotatedOffset.x,
      y: agent.position.y + rotatedOffset.y,
    };

    return {
      relative,
      position,
      contents: world.getCellContents(position),
    };
  });
}

export function createObservation(world: WarehouseWorld): Observation {
  return {
    step: world.getStepCount(),
    goal: world.getGoal(),
    agent: world.getAgentState(),
    visibleCells: buildVisibleCells(world),
    knownObjects: {
      redCrate: world.getKnownObjects().redCrate,
      loadingZone: world.getKnownObjects().loadingZone,
    },
    validActions: [...VALID_ACTIONS],
  };
}

export function summarizeObservation(observation: Observation): string {
  const frontCell = observation.visibleCells.find((cell) => cell.relative === "front");
  const redCrate = observation.knownObjects.redCrate;

  return [
    `agent=(${observation.agent.position.x},${observation.agent.position.y})`,
    `facing=${observation.agent.direction}`,
    `inventory=${observation.agent.inventory ?? "empty"}`,
    `front=${frontCell?.contents.join("+") ?? "unknown"}`,
    `crate=${redCrate ? `(${redCrate.x},${redCrate.y})` : observation.agent.inventory === "red_crate" ? "carried" : "unknown"}`,
    `loadingZone=(${observation.knownObjects.loadingZone.x},${observation.knownObjects.loadingZone.y})`,
  ].join(" | ");
}