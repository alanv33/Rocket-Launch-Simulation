import { create } from 'zustand';
import { type SimState, type Telemetry } from '.';
import { computeAirDensity, stepRocketPhysics } from '../physics/rocketPhysics';

const DEFAULT_LAUNCH_ANGLE = 90;
const DEFAULT_TIME_SCALE = 1;
const DEFAULT_ENVIRONMENT = {
    gravity: 9.8,
    surfaceAirDensity: 1.225,
};
const DEFAULT_ROCKET = {
    dryMass: 1000,
    fuelMass: 4000,
    thrustForce: 120000,
    burnRate: 50,
    dragCoefficient: 0.5,
};

function createInitialTelemetry(
    fuelMass: number,
    launchAngle: number,
    surfaceAirDensity: number
): Telemetry {
    return {
        position: { x: 0, y: 0 },
        velocity: { x: 0, y: 0 },
        acceleration: { x: 0, y: 0 },
        altitude: 0,
        totalVelocity: 0,
        timeElapsed: 0,
        remainingFuel: fuelMass,
        orientationDeg: launchAngle,
        isThrusting: false,
        hasLiftedOff: false,
        maxAltitude: 0,
        maxVelocity: 0,
        airDensityAtAltitude: computeAirDensity(surfaceAirDensity, 0),
        dragForce: 0,
    };
}

export const useSimState = create<SimState>((set, get) => ({
    launchAngle: DEFAULT_LAUNCH_ANGLE,
    environment: { ...DEFAULT_ENVIRONMENT },
    rocket: { ...DEFAULT_ROCKET },
    status: 'idle',
    timeScale: DEFAULT_TIME_SCALE,
    telemetry: createInitialTelemetry(
        DEFAULT_ROCKET.fuelMass,
        DEFAULT_LAUNCH_ANGLE,
        DEFAULT_ENVIRONMENT.surfaceAirDensity
    ),
    trajectory: [{ x: 0, y: 0 }],

    setLaunchAngle: (newAngle) =>
        set((state) => ({
            launchAngle: newAngle,
            telemetry:
                state.status === 'idle'
                    ? { ...state.telemetry, orientationDeg: newAngle }
                    : state.telemetry,
        })),
    setDryMass: (newMass: number) =>
        set((state) => ({
            rocket: {
                ...state.rocket,
                dryMass: newMass,
            },
        })),
    setBurnRate: (newRate: number) =>
        set((state) => ({
            rocket: {
                ...state.rocket,
                burnRate: newRate,
            },
        })),
    setAirDensity: (newDensity: number) =>
        set((state) => ({
            environment: {
                ...state.environment,
                surfaceAirDensity: newDensity,
            },
            telemetry:
                state.status === 'idle'
                    ? {
                          ...state.telemetry,
                          airDensityAtAltitude: computeAirDensity(newDensity, 0),
                      }
                    : state.telemetry,
        })),
    updateDrag: (newDrag: number) =>
        set((state) => ({
            rocket: {
                ...state.rocket,
                dragCoefficient: newDrag,
            },
        })),
    updateThrust: (newThrust: number) =>
        set((state) => ({
            rocket: {
                ...state.rocket,
                thrustForce: newThrust,
            },
        })),
    updateTelemetry: (newTelemetry) => set({ telemetry: newTelemetry }),
    updateGravity: (newGravity: number) =>
        set((state) => ({
            environment: {
                ...state.environment,
                gravity: newGravity,
            },
        })),
    updateFuel: (newFuelMass: number) =>
        set((state) => ({
            rocket: {
                ...state.rocket,
                fuelMass: newFuelMass,
            },
            telemetry:
                state.status === 'idle'
                    ? { ...state.telemetry, remainingFuel: newFuelMass }
                    : state.telemetry,
        })),

    setTimeScale: (scale: number) => set({ timeScale: scale }),

    launch: () => {
        const state = get();
        const initialTelemetry = createInitialTelemetry(
            state.rocket.fuelMass,
            state.launchAngle,
            state.environment.surfaceAirDensity
        );
        set({
            status: 'running',
            telemetry: initialTelemetry,
            trajectory: [{ x: 0, y: 0 }],
        });
    },

    pause: () =>
        set((state) => (state.status === 'running' ? { status: 'paused' } : state)),

    resume: () =>
        set((state) => (state.status === 'paused' ? { status: 'running' } : state)),

    reset: () =>
        set((state) => {
            if (state.status !== 'running') {
                return {
                    launchAngle: DEFAULT_LAUNCH_ANGLE,
                    environment: { ...DEFAULT_ENVIRONMENT },
                    rocket: { ...DEFAULT_ROCKET },
                    timeScale: DEFAULT_TIME_SCALE,
                    status: 'idle',
                    telemetry: createInitialTelemetry(
                        DEFAULT_ROCKET.fuelMass,
                        DEFAULT_LAUNCH_ANGLE,
                        DEFAULT_ENVIRONMENT.surfaceAirDensity
                    ),
                    trajectory: [{ x: 0, y: 0 }],
                };
            }
            return {
                status: 'idle',
                telemetry: createInitialTelemetry(
                    state.rocket.fuelMass,
                    state.launchAngle,
                    state.environment.surfaceAirDensity
                ),
                trajectory: [{ x: 0, y: 0 }],
            };
        }),

    stepSimulation: (dt: number) =>
        set((state) => {
            if (state.status !== 'running') return state;
            const scaledDt = dt * state.timeScale;
            const { telemetry: nextTelemetry, landed } = stepRocketPhysics(
                state.telemetry,
                state.rocket,
                state.environment,
                state.launchAngle,
                scaledDt
            );

            // Append trajectory point when moved enough to keep array compact
            const lastPt = state.trajectory[state.trajectory.length - 1];
            const distMoved = lastPt
                ? Math.hypot(
                      nextTelemetry.position.x - lastPt.x,
                      nextTelemetry.position.y - lastPt.y
                  )
                : Infinity;

            let nextTrajectory = state.trajectory;
            if (distMoved > 2 || landed) {
                nextTrajectory = [...state.trajectory, { ...nextTelemetry.position }];
                if (nextTrajectory.length > 2000) {
                    nextTrajectory = nextTrajectory.filter((_, i) => i % 2 === 0 || i === nextTrajectory.length - 1);
                }
            }

            return {
                telemetry: nextTelemetry,
                trajectory: nextTrajectory,
                status: landed ? 'landed' : 'running',
            };
        }),
}));
