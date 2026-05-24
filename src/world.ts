import type {
  ActionName,
  ActionResult,
  AgentState,
  CellContent,
  Direction,
  Position,
  WorldObjectLocations,
  WorldSnapshot,
} from "./types";

export const GRID_SIZE = 10;

export const WALL_COORDINATES: Position[] = [
  { x: 3, y: 0 },
  { x: 3, y: 1 },
  { x: 3, y: 2 },
  { x: 3, y: 3 },
  { x: 3, y: 4 },
  { x: 3, y: 5 },
  { x: 3, y: 6 },
  { x: 5, y: 3 },
  { x: 5, y: 4 },
  { x: 5, y: 5 },
  { x: 6, y: 5 },
  { x: 7, y: 5 },
  { x: 1, y: 7 },
  { x: 2, y: 7 },
  { x: 3, y: 7 },
  { x: 4, y: 7 },
];

const WALLS = new Set<string>(WALL_COORDINATES.map((position) => `${position.x},${position.y}`));

const DIRECTION_ORDER: Direction[] = ["north", "east", "south", "west"];

function keyForPosition(position: Position): string {
  return `${position.x},${position.y}`;
}

function positionsEqual(left: Position | null, right: Position | null): boolean {
  return left?.x === right?.x && left?.y === right?.y;
}

function clonePosition(position: Position): Position {
  return { ...position };
}

export class WarehouseWorld {
  public readonly size = GRID_SIZE;

  private readonly goal = "Find the red crate, pick it up, and deliver it to the loading zone.";

  private readonly loadingZone: Position = { x: 8, y: 8 };

  private redCrate: Position | null = { x: 7, y: 2 };

  private readonly agent: AgentState = {
    position: { x: 1, y: 1 },
    direction: "east",
    inventory: null,
  };

  private stepCount = 0;

  private goalComplete = false;

  public getGoal(): string {
    return this.goal;
  }

  public getStepCount(): number {
    return this.stepCount;
  }

  public incrementStep(): void {
    this.stepCount += 1;
  }

  public getAgentState(): AgentState {
    return {
      position: clonePosition(this.agent.position),
      direction: this.agent.direction,
      inventory: this.agent.inventory,
    };
  }

  public getKnownObjects(): WorldObjectLocations {
    return {
      redCrate: this.redCrate ? clonePosition(this.redCrate) : null,
      loadingZone: clonePosition(this.loadingZone),
    };
  }

  public isGoalComplete(): boolean {
    return this.goalComplete;
  }

  public getSnapshot(): WorldSnapshot {
    return {
      step: this.stepCount,
      agent: this.getAgentState(),
      objects: this.getKnownObjects(),
      goalComplete: this.goalComplete,
    };
  }

  public isInsideGrid(position: Position): boolean {
    return position.x >= 0 && position.x < this.size && position.y >= 0 && position.y < this.size;
  }

  public isWall(position: Position): boolean {
    return WALLS.has(keyForPosition(position));
  }

  public getCellContents(position: Position): CellContent[] {
    if (!this.isInsideGrid(position)) {
      return ["wall"];
    }

    if (this.isWall(position)) {
      return ["wall"];
    }

    const contents: CellContent[] = [];

    if (positionsEqual(position, this.redCrate)) {
      contents.push("red_crate");
    }

    if (positionsEqual(position, this.loadingZone)) {
      contents.push("loading_zone");
    }

    if (positionsEqual(position, this.agent.position)) {
      contents.push("agent");
    }

    if (contents.length === 0) {
      contents.push("empty");
    }

    return contents;
  }

  public getAdjacentPosition(direction: Direction, origin: Position = this.agent.position): Position {
    switch (direction) {
      case "north":
        return { x: origin.x, y: origin.y - 1 };
      case "east":
        return { x: origin.x + 1, y: origin.y };
      case "south":
        return { x: origin.x, y: origin.y + 1 };
      case "west":
        return { x: origin.x - 1, y: origin.y };
    }
  }

  public applyAction(action: ActionName): ActionResult {
    switch (action) {
      case "move_forward":
        return this.moveForward();
      case "turn_left":
        return this.turn(-1);
      case "turn_right":
        return this.turn(1);
      case "look":
        return {
          success: true,
          message: "Agent scans the nearby cells.",
          stateChanged: false,
          goalComplete: this.goalComplete,
        };
      case "pick_up":
        return this.pickUp();
      case "drop":
        return this.drop();
      default:
        return {
          success: false,
          message: `Unknown action: ${action}`,
          stateChanged: false,
          goalComplete: this.goalComplete,
        };
    }
  }

  private moveForward(): ActionResult {
    const nextPosition = this.getAdjacentPosition(this.agent.direction);

    if (!this.isInsideGrid(nextPosition) || this.isWall(nextPosition)) {
      return {
        success: false,
        message: `Move blocked at (${nextPosition.x}, ${nextPosition.y}).`,
        stateChanged: false,
        goalComplete: this.goalComplete,
      };
    }

    this.agent.position = nextPosition;
    return {
      success: true,
      message: `Agent moved to (${nextPosition.x}, ${nextPosition.y}).`,
      stateChanged: true,
      goalComplete: this.goalComplete,
    };
  }

  private turn(offset: -1 | 1): ActionResult {
    const index = DIRECTION_ORDER.indexOf(this.agent.direction);
    const nextIndex = (index + offset + DIRECTION_ORDER.length) % DIRECTION_ORDER.length;
    this.agent.direction = DIRECTION_ORDER[nextIndex];

    return {
      success: true,
      message: `Agent is now facing ${this.agent.direction}.`,
      stateChanged: true,
      goalComplete: this.goalComplete,
    };
  }

  private pickUp(): ActionResult {
    if (this.agent.inventory !== null) {
      return {
        success: false,
        message: "Cannot pick up: inventory already occupied.",
        stateChanged: false,
        goalComplete: this.goalComplete,
      };
    }

    if (!positionsEqual(this.agent.position, this.redCrate)) {
      return {
        success: false,
        message: "Cannot pick up: no red crate on the current cell.",
        stateChanged: false,
        goalComplete: this.goalComplete,
      };
    }

    this.redCrate = null;
    this.agent.inventory = "red_crate";

    return {
      success: true,
      message: "Agent picked up the red crate.",
      stateChanged: true,
      goalComplete: this.goalComplete,
    };
  }

  private drop(): ActionResult {
    if (this.agent.inventory !== "red_crate") {
      return {
        success: false,
        message: "Cannot drop: inventory is empty.",
        stateChanged: false,
        goalComplete: this.goalComplete,
      };
    }

    this.agent.inventory = null;
    this.redCrate = clonePosition(this.agent.position);

    if (positionsEqual(this.redCrate, this.loadingZone)) {
      this.goalComplete = true;
      return {
        success: true,
        message: "Agent dropped the red crate on the loading zone. Goal complete.",
        stateChanged: true,
        goalComplete: true,
      };
    }

    return {
      success: true,
      message: `Agent dropped the red crate at (${this.agent.position.x}, ${this.agent.position.y}).`,
      stateChanged: true,
      goalComplete: false,
    };
  }
}