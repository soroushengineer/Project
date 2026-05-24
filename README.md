# LLM Agent in a Virtual World

This project demonstrates an LLM agent harness in a 2D warehouse grid world. The challenge is to place an agent in a virtual environment, give it structured observations, constrain it to a strict action space, and show that it can complete a goal-directed task end to end.

The system simulates a warehouse robot that must find a red crate, pick it up, and deliver it to a loading zone. Each loop iteration produces a JSON observation, asks an LLM client for exactly one JSON action, validates that action inside the environment, applies it if legal, and logs the result.

## What the System Does

- Creates a 10x10 warehouse world with obstacles, a red crate, a loading zone, and an agent start state.
- Exposes the agent state and nearby surroundings as structured JSON observations.
- Restricts the model to six allowed actions: `move_forward`, `turn_left`, `turn_right`, `look`, `pick_up`, and `drop`.
- Supports real LLM mode through OpenAI or Anthropic API keys.
- Falls back to a deterministic mock planner when no API key is present.
- Validates every action inside the world so invalid or malformed output cannot break the simulation.
- Prints step-by-step logs that show the observe -> reason -> act loop working.

## How to Run

```bash
npm install
cp .env.example .env
npm run dev
```

To build and run the compiled output:

```bash
npm run build
npm start
```

## Real LLM Mode

Add one of the following to `.env`:

```bash
OPENAI_API_KEY=your_key_here
OPENAI_MODEL=gpt-4o-mini
```

or

```bash
ANTHROPIC_API_KEY=your_key_here
ANTHROPIC_MODEL=claude-3-5-haiku-latest
```

If `OPENAI_API_KEY` is set, the project uses OpenAI. Otherwise, if `ANTHROPIC_API_KEY` is set, it uses Anthropic. If neither key is present, it uses the mock LLM automatically.

The prompt instructs the model to return only valid JSON like:

```json
{
  "action": "move_forward",
  "reasoning": "I need to move closer to the crate."
}
```

Responses are parsed and validated with Zod. If the model returns invalid JSON or an unsupported action, the client retries and then falls back to a safe action.

## Mock Mode

Mock mode is deterministic and requires no API key. It uses the same observation and action contract as a real LLM client, but plans predictable steps to complete the warehouse task. This keeps the project runnable in any environment and provides a baseline demonstration of the harness.

## Example Output

Example log excerpt:

```text
LLM mode: mock
Goal: Find the red crate, pick it up, and deliver it to the loading zone.
Starting agent loop.

Step 10
Observation: agent=(7,2) | facing=west | inventory=empty | front=empty | crate=(7,2) | loadingZone=(8,8)
Action: pick_up
Reasoning (mock): I am on the crate, so I should pick it up.
Result: ok - Agent picked up the red crate.
---
Step 43
Observation: agent=(8,8) | facing=south | inventory=red_crate | front=empty | crate=carried | loadingZone=(8,8)
Action: drop
Reasoning (mock): I reached the loading zone, so I should drop the crate.
Result: ok - Agent dropped the red crate on the loading zone. Goal complete.
---
SUCCESS: goal completed in 43 steps.
```

The full example run is stored in [examples/successful-run.log](/Users/soroush.alimardani/project/examples/successful-run.log).

## Project Structure

```text
src/
  actions.ts
  agent.ts
  llm.ts
  main.ts
  observation.ts
  types.ts
  world.ts
examples/
  successful-run.log
README.md
package.json
tsconfig.json
.env.example
.gitignore
```

## Design Choices

- Structured JSON observations make the agent interface explicit, machine-readable, and easy to inspect in logs. This is closer to a real agent harness than free-form text prompts because the model sees stable keys and predictable state fields.
- A restricted action space reduces ambiguity and prevents the model from inventing unsupported commands. That makes reasoning easier to evaluate and environment control much safer.
- Environment-side action validation is essential because LLM output is untrusted. The world enforces movement boundaries, wall collisions, pick-up rules, and drop conditions regardless of what the model requests.
- The observe -> reason -> act loop demonstrates the agent harness pattern directly: state is observed, an external planner chooses a next action, and the environment remains the source of truth for execution.

## Limitations and Possible Extensions

- Partial observability: the current observation exposes known object locations directly rather than requiring discovery.
- Memory: the mock planner and current prompts do not maintain a separate memory system beyond the observation payload.
- More complex tasks: the world has a single crate and a single delivery objective.
- 3D world: the simulation is 2D and discrete rather than continuous or embodied.
- Robotics-style sensors: future versions could replace direct cell visibility with ray casts, lidar-style scans, or noisy sensor streams.

## Notes on Validation

- The environment rejects illegal moves into walls or outside the grid.
- The environment rejects `pick_up` unless the agent is on the crate and has empty inventory.
- The environment rejects `drop` unless the agent is carrying the crate.
- The run stops after 50 steps if the goal is not complete.