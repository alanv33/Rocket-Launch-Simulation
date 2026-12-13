import { type EnvironmentParams, type Stage, type Telemetry, type Vector2D } from '../types';

/** Scale height of Earth-like atmosphere in meters */
const ATMOSPHERE_SCALE_HEIGHT = 8500;

/** Reference cross-sectional area of the rocket in m^2 */
const REFERENCE_AREA = 1.0;

/** Maximum physics substep in seconds for numerical stability */
const MAX_SUBSTEP_DT = 1 / 60;

export interface StepResult {
    telemetry: Telemetry;
    landed: boolean;
}

/**
 * Computes air density at a given altitude using an exponential atmosphere model.
 */
export function computeAirDensity(surfaceDensity: number, altitude: number): number {
    if (surfaceDensity <= 0) return 0;
    const h = Math.max(0, altitude);
    return surfaceDensity * Math.exp(-h / ATMOSPHERE_SCALE_HEIGHT);
}

/**
 * Computes the rocket's orientation angle in radians.
 * On the pad or at very low speed, it follows the configured launch angle.
 * Once moving through the air, aerodynamic stability aligns it with the velocity vector (gravity turn).
 */
function computeOrientationRad(
    velocity: Vector2D,
    launchAngleDeg: number,
    hasLiftedOff: boolean
): number {
    const speed = Math.hypot(velocity.x, velocity.y);
    if (!hasLiftedOff || speed < 2.0) {
        return (launchAngleDeg * Math.PI) / 180;
    }
    return Math.atan2(velocity.y, velocity.x);
}

/**
 * Computes total acceleration (ax, ay) and drag magnitude for a given state.
 */
function computeAcceleration(
    pos: Vector2D,
    vel: Vector2D,
    mass: number,
    thrust: number,
    orientationRad: number,
    dragCoefficient: number,
    env: EnvironmentParams
): { acc: Vector2D; dragForce: number; airDensity: number } {
    const safeMass = Math.max(mass, 1e-3);
    const airDensity = computeAirDensity(env.surfaceAirDensity, pos.y);
    const speed = Math.hypot(vel.x, vel.y);

    // Thrust vector along rocket axis
    const fxThrust = thrust * Math.cos(orientationRad);
    const fyThrust = thrust * Math.sin(orientationRad);

    // Aerodynamic drag opposing velocity: F_d = 0.5 * rho * v^2 * Cd * A
    const dragForce = 0.5 * airDensity * speed * speed * dragCoefficient * REFERENCE_AREA;
    const fxDrag = speed > 1e-6 ? -dragForce * (vel.x / speed) : 0;
    const fyDrag = speed > 1e-6 ? -dragForce * (vel.y / speed) : 0;

    // Gravity acting downward (-y)
    const fyGravity = -safeMass * env.gravity;

    return {
        acc: {
            x: (fxThrust + fxDrag) / safeMass,
            y: (fyThrust + fyDrag + fyGravity) / safeMass,
        },
        dragForce,
        airDensity,
    };
}

/**
 * Advances the rocket simulation by `dt` seconds using RK4 integration with substepping.
 */
export function stepRocketPhysics(
    current: Telemetry,
    rocket: Stage,
    env: EnvironmentParams,
    launchAngleDeg: number,
    dt: number
): StepResult {
    if (dt <= 0) {
        return { telemetry: current, landed: false };
    }

    const steps = Math.max(1, Math.ceil(dt / MAX_SUBSTEP_DT));
    const h = dt / steps;

    let pos = { ...current.position };
    let vel = { ...current.velocity };
    let acc = { ...current.acceleration };
    let remainingFuel = current.remainingFuel;
    let timeElapsed = current.timeElapsed;
    let hasLiftedOff = current.hasLiftedOff;
    let maxAltitude = current.maxAltitude;
    let maxVelocity = current.maxVelocity;
    let isThrusting = false;
    let lastDrag = current.dragForce;
    let lastAirDensity = current.airDensityAtAltitude;
    let orientationRad = (current.orientationDeg * Math.PI) / 180;
    let landed = false;

    for (let i = 0; i < steps; i++) {
        // Determine fuel burned and effective thrust for this substep
        let effectiveThrust = 0;
        if (remainingFuel > 0 && rocket.thrustForce > 0) {
            if (rocket.burnRate > 0) {
                const maxBurn = rocket.burnRate * h;
                const burned = Math.min(remainingFuel, maxBurn);
                effectiveThrust = rocket.thrustForce * (burned / maxBurn);
                remainingFuel = Math.max(0, remainingFuel - burned);
            } else {
                // Zero burn rate means infinite fuel duration
                effectiveThrust = rocket.thrustForce;
            }
            isThrusting = effectiveThrust > 0;
        } else {
            isThrusting = false;
        }

        // Average mass over the substep
        const currentMass = rocket.dryMass + remainingFuel;
        orientationRad = computeOrientationRad(vel, launchAngleDeg, hasLiftedOff);

        // Check launchpad constraint before liftoff
        if (!hasLiftedOff && pos.y <= 0) {
            const padCheck = computeAcceleration(
                pos,
                vel,
                currentMass,
                effectiveThrust,
                orientationRad,
                rocket.dragCoefficient,
                env
            );
            if (padCheck.acc.y <= 0) {
                // Held down by gravity on the flat launchpad
                pos = { x: pos.x, y: 0 };
                vel = { x: 0, y: 0 };
                acc = { x: 0, y: 0 };
                lastDrag = 0;
                lastAirDensity = padCheck.airDensity;
                timeElapsed += h;
                continue;
            }
        }

        // RK4 integration for position and velocity
        const k1v = computeAcceleration(
            pos, vel, currentMass, effectiveThrust, orientationRad, rocket.dragCoefficient, env
        );
        const k1p = vel;

        const p2 = { x: pos.x + 0.5 * h * k1p.x, y: pos.y + 0.5 * h * k1p.y };
        const v2 = { x: vel.x + 0.5 * h * k1v.acc.x, y: vel.y + 0.5 * h * k1v.acc.y };
        const k2v = computeAcceleration(
            p2, v2, currentMass, effectiveThrust, orientationRad, rocket.dragCoefficient, env
        );
        const k2p = v2;

        const p3 = { x: pos.x + 0.5 * h * k2p.x, y: pos.y + 0.5 * h * k2p.y };
        const v3 = { x: vel.x + 0.5 * h * k2v.acc.x, y: vel.y + 0.5 * h * k2v.acc.y };
        const k3v = computeAcceleration(
            p3, v3, currentMass, effectiveThrust, orientationRad, rocket.dragCoefficient, env
        );
        const k3p = v3;

        const p4 = { x: pos.x + h * k3p.x, y: pos.y + h * k3p.y };
        const v4 = { x: vel.x + h * k3v.acc.x, y: vel.y + h * k3v.acc.y };
        const k4v = computeAcceleration(
            p4, v4, currentMass, effectiveThrust, orientationRad, rocket.dragCoefficient, env
        );
        const k4p = v4;

        const prevY = pos.y;
        pos = {
            x: pos.x + (h / 6) * (k1p.x + 2 * k2p.x + 2 * k3p.x + k4p.x),
            y: pos.y + (h / 6) * (k1p.y + 2 * k2p.y + 2 * k3p.y + k4p.y),
        };
        vel = {
            x: vel.x + (h / 6) * (k1v.acc.x + 2 * k2v.acc.x + 2 * k3v.acc.x + k4v.acc.x),
            y: vel.y + (h / 6) * (k1v.acc.y + 2 * k2v.acc.y + 2 * k3v.acc.y + k4v.acc.y),
        };

        acc = k1v.acc;
        lastDrag = k1v.dragForce;
        lastAirDensity = k1v.airDensity;
        timeElapsed += h;

        if (pos.y > 0.05) {
            hasLiftedOff = true;
        }

        const speed = Math.hypot(vel.x, vel.y);
        if (pos.y > maxAltitude) maxAltitude = pos.y;
        if (speed > maxVelocity) maxVelocity = speed;

        // Check ground impact after liftoff
        if (hasLiftedOff && pos.y <= 0 && vel.y < 0) {
            // Interpolate exact impact x position
            const frac = prevY > 0 ? prevY / (prevY - pos.y) : 1;
            const impactX = current.position.x + frac * (pos.x - current.position.x);
            pos = { x: Number.isFinite(impactX) ? impactX : pos.x, y: 0 };
            vel = { x: 0, y: 0 };
            acc = { x: 0, y: 0 };
            isThrusting = false;
            landed = true;
            break;
        }
    }

    const totalVelocity = Math.hypot(vel.x, vel.y);
    const orientationDeg = (orientationRad * 180) / Math.PI;

    return {
        telemetry: {
            position: pos,
            velocity: vel,
            acceleration: acc,
            altitude: Math.max(0, pos.y),
            totalVelocity,
            timeElapsed,
            remainingFuel,
            orientationDeg,
            isThrusting,
            hasLiftedOff,
            maxAltitude,
            maxVelocity,
            airDensityAtAltitude: lastAirDensity,
            dragForce: lastDrag,
        },
        landed,
    };
}
