# Orbital Simulator — 2D Rocket Launch Physics Simulator

An interactive online rocket launch simulator built with React, TypeScript, Vite, and Zustand. Configure your rocket and planetary environment, launch from a flat ground plane, and watch the trajectory, forces, and telemetry evolve in real time.

## Features

- **Real-Time 2D Physics**: Simulates thrust, fuel depletion, gravity, aerodynamic drag, and exponential atmospheric thinning using sub-stepped 4th-order Runge-Kutta (RK4) integration.
- **Dynamic Simulation Viewport**:
  - Sky-to-space gradient with stars appearing at high altitudes.
  - Flat ground plane with scaled launchpad, downrange distance ticks, altitude gridlines, and a dashed flight trajectory trail.
  - **Camera Modes**: Switch between **Overview** (auto-zooms to fit the entire flight path and launchpad) and **Follow Rocket** (tracks the rocket closely during ascent).
- **Live Telemetry HUD**: Displays flight phase, mission elapsed time (`T+`), altitude, downrange distance, speed, $V_x / V_y$, acceleration ($\text{m/s}^2$ and $g$), remaining fuel bar, apogee, max speed, local air density, and drag force.
- **Interactive Control Panel**:
  - **Launch / Pause / Resume / Relaunch / Reset** controls (`Reset` restores all parameters to defaults when the simulation is not running).
  - **Sim Speed** selector (`1x`, `2x`, `5x`, `10x`).
  - Live **Total Mass** and **Thrust-to-Weight Ratio (TWR)** readouts.
  - Sliders and numeric inputs for all rocket and environment parameters.

## Physics Model

All simulation math is implemented in [`src/physics/rocketPhysics.ts`](src/physics/rocketPhysics.ts):

- **Mass & Fuel Burn**:
  $$m(t) = m_{\text{dry}} + m_{\text{fuel}}(t), \qquad \Delta m = \min\big(m_{\text{fuel}}, \; \dot{m} \cdot h\big)$$
- **Exponential Atmosphere** (scale height $H = 8500\text{ m}$):
  $$\rho(y) = \rho_0 \exp\!\left(-\frac{\max(0, y)}{8500}\right)$$
- **Forces** (reference area $A = 1.0\text{ m}^2$):
  - **Thrust**: $\vec{F}_T = (F_{\text{eff}} \cos\theta, \; F_{\text{eff}} \sin\theta)$
  - **Drag**: $\vec{F}_D = -\frac{1}{2} \rho(y) \, v^2 \, C_d \, A \, \hat{v}$
  - **Gravity**: $\vec{F}_g = (0, \; -m \, g)$
- **Orientation**: Follows `launchAngle` on the pad and at low speed ($|\vec{v}| < 2\text{ m/s}$), then aligns with the velocity vector $\operatorname{atan2}(v_y, v_x)$ for a natural gravity turn.
- **Integration**: 4th-order Runge-Kutta (RK4) with substeps capped at `1/60` s, launchpad normal-force constraint before liftoff, and ground-impact interpolation at $y = 0$.

## Configurable Parameters

| Parameter | Default | Range | Unit |
| --- | --- | --- | --- |
| Launch Angle | `90` | `0` – `160` | ° |
| Fuel Mass | `4000` | `0` – `50000` | kg |
| Dry Mass | `1000` | `10` – `10000` | kg |
| Thrust | `120000` | `0` – `2000000` | N |
| Burn Rate | `50` | `1` – `500` | kg/s |
| Drag Coefficient ($C_d$) | `0.5` | `0` – `5` | — |
| Gravity | `9.8` | `0` – `50` | $\text{m/s}^2$ |
| Surface Air Density | `1.225` | `0` – `100` | $\text{kg/m}^3$ |

## Getting Started

```bash
npm install
npm run dev
```

Other scripts:

```bash
npm run build   # Type-check and build production bundle
npm run lint    # Run ESLint
```

## Project Structure

- [`src/physics/rocketPhysics.ts`](src/physics/rocketPhysics.ts) — RK4 physics integrator and force/atmosphere calculations
- [`src/types/index.ts`](src/types/index.ts) — TypeScript interfaces for simulation state and telemetry
- [`src/types/stores.ts`](src/types/stores.ts) — Zustand store managing configuration, lifecycle, and simulation stepping
- [`src/components/SimulationScreen.tsx`](src/components/SimulationScreen.tsx) — Canvas renderer, camera system, and telemetry HUD
- [`src/components/Rocket.tsx`](src/components/Rocket.tsx) — SVG rocket with orientation and animated exhaust plume
- [`src/components/ControlPanel.tsx`](src/components/ControlPanel.tsx) — Launch controls, sim speed, TWR readout, and parameter inputs
