export interface Vector2D {
    x: number;
    y: number;
}

export interface EnvironmentParams {
    surfaceAirDensity: number;
    gravity: number;
}

export interface Stage {
    dryMass: number;
    fuelMass: number;
    thrustForce: number;
    burnRate: number;
    dragCoefficient: number;
}

export type SimStatus = 'idle' | 'running' | 'paused' | 'landed';

export interface Telemetry {
    position: Vector2D;
    velocity: Vector2D;
    acceleration: Vector2D;
    altitude: number;
    totalVelocity: number;
    timeElapsed: number;
    remainingFuel: number;
    orientationDeg: number;
    isThrusting: boolean;
    hasLiftedOff: boolean;
    maxAltitude: number;
    maxVelocity: number;
    airDensityAtAltitude: number;
    dragForce: number;
}

export interface SimState {
    launchAngle: number;
    rocket: Stage;
    environment: EnvironmentParams;
    status: SimStatus;
    timeScale: number;
    telemetry: Telemetry;
    trajectory: Vector2D[];

    setLaunchAngle: (angle: number) => void;
    setDryMass: (mass: number) => void;
    setBurnRate: (rate: number) => void;
    setAirDensity: (density: number) => void;
    updateDrag: (drag: number) => void;
    updateThrust: (thrust: number) => void;
    updateTelemetry: (newTelemetry: Telemetry) => void;
    updateGravity: (newGravity: number) => void;
    updateFuel: (newFuelMass: number) => void;

    setTimeScale: (scale: number) => void;
    launch: () => void;
    pause: () => void;
    resume: () => void;
    reset: () => void;
    stepSimulation: (dt: number) => void;
}
