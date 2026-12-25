Build a complete, playable 3D Japanese UFO Catcher (claw machine) web game using Three.js and cannon-es physics. Deliver it as a clean, self-contained project (index.html + main.js + style.css, or a single HTML file using ES module CDN imports from esm.sh).

### 1. Visuals & Cabinet Setup
- **Arcade Cabinet:** Build a bright, glossy Japanese-style UFO Catcher cabinet with clear glass front and side panels, a neon-lit marquee at the top, and crisp white interior LED lighting with soft shadows.
- **Playfield:** Include a textured floor, a recessed drop chute in the front-left corner surrounded by a clear acrylic barrier lip, and a physical sensor zone inside the chute to detect wins.
- **Overhead Gantry:** Build a visible X/Z rail system at the top of the cabinet with a sliding carriage and a retractable cable/rod connected to the claw assembly.

### 2. Realistic Physics (cannon-es) — NO Magnetic Snapping
- **Hinged 2-Prong UFO Claw:** Construct the claw from a central head and two curved, hinged prongs (using `HingeConstraint` or kinematic-to-dynamic spring-damped joints).
- **Torque Limits & Slippage:** Never weld, parent, or magnetically snap prizes to the claw. The prongs must close with a capped motor force/torque and realistic friction (`ContactMaterial`) so that off-center grabs wobble, slip, or drop naturally during the lift.
- **Weighted Prizes:** Spawn 8–10 procedural 3D prizes with distinct shapes, colors, and physics properties:
  - Rectangular figure boxes (with slightly off-center mass so they tip realistically).
  - Multi-sphere "plushie" critters (head + body + ears) with higher friction and bounciness.
  - Capsule spheres (low friction, hard to grip).
  - 1 rare "Golden" prize tucked near the back corner.
- **Persistent State:** Never reset prize positions between turns. Micro-progress (nudging, tipping, dragging closer to the chute) must persist until a prize falls into the chute or the player clicks "Staff Reset."

### 3. Authentic Controls & State Machine
Implement a strict state machine: `IDLE` -> `MOVING_X` -> `WAIT_Z` -> `MOVING_Z` -> `DROPPING` -> `GRABBING` -> `LIFTING` -> `RETURNING` -> `RELEASING` -> `IDLE`.
- **Two-Button Arcade Controls (Keyboard + On-Screen UI):**
  - **Button 1 (Hold `D` / `Right Arrow` or UI button):** Moves the gantry along the X-axis. Releasing permanently locks X and advances to `WAIT_Z`.
  - **Button 2 (Hold `W` / `Up Arrow` or UI button):** Moves the gantry along the Z-axis. Releasing locks Z and immediately triggers `DROPPING`.
  - Players cannot undo or reverse movement once a button is released.
- **Locked Camera Views:** Do NOT allow free-orbit camera controls during gameplay. Provide a crisp toggle button (and `Space` / `V` hotkey) to switch smoothly between:
  - **Front View:** Looking straight through the front glass.
  - **Side View:** Looking through the right glass panel to judge Z-depth.

### 4. Arcade "Juice" & Procedural Audio (Web Audio API)
Generate all sound effects procedurally with the Web Audio API (no external audio files):
- Mechanical motor whirr while the gantry moves in X or Z.
- Rising/descending arcade synth tones while the claw drops and lifts.
- Crisp plastic clack when the claw closes and a heavy thud when a prize hits the chute.
- Celebratory upbeat arcade jingle + flashing rainbow interior cabinet LEDs when a prize is won.

### 5. Economy, Persistence & Trophy Shelf
- **Coin System:** Start the player with ¥1,000 (¥100 per play). Display remaining yen, total yen spent, and total wins in a clean arcade HUD. Include an "Insert ¥500" button and a "Call Staff (Reset Prizes)" button.
- **Trophy Shelf:** When a prize drops into the chute, show a brief "GET!" celebration banner and add that prize to a persistent `localStorage` collection. Include a "Trophy Shelf" button that opens a sleek modal/drawer displaying all won prizes (with counts and rarity badges).

### 6. Tuning & Debug Panel
Include a collapsible "Arcade Operator" debug drawer (closed by default) with sliders for **Claw Grip Strength**, **Claw Friction**, and **Drop Depth** so I can tune the machine from "generous" to "brutal Japanese arcade" without editing code.
