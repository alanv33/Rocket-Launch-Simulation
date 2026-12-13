import { useEffect, useRef, useState } from "react";
import Rocket from "./Rocket";
import { useSimState } from "../types/stores";

type CameraMode = "overview" | "follow";

function formatDistance(meters: number): string {
    const abs = Math.abs(meters);
    if (abs >= 1000) {
        return `${(meters / 1000).toFixed(2)} km`;
    }
    return `${meters.toFixed(1)} m`;
}

function niceStep(range: number, targetTicks: number): number {
    if (range <= 0) return 50;
    const rough = range / Math.max(1, targetTicks);
    const pow10 = Math.pow(10, Math.floor(Math.log10(rough)));
    const frac = rough / pow10;
    let niceFrac: number;
    if (frac <= 1) niceFrac = 1;
    else if (frac <= 2) niceFrac = 2;
    else if (frac <= 5) niceFrac = 5;
    else niceFrac = 10;
    return niceFrac * pow10;
}

export default function SimulationScreen() {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [viewport, setViewport] = useState({ width: 900, height: 500 });
    const [cameraMode, setCameraMode] = useState<CameraMode>("overview");

    const status = useSimState((s) => s.status);
    const telemetry = useSimState((s) => s.telemetry);
    const trajectory = useSimState((s) => s.trajectory);
    const fuelMass = useSimState((s) => s.rocket.fuelMass);
    const thrustForce = useSimState((s) => s.rocket.thrustForce);
    const gravity = useSimState((s) => s.environment.gravity);
    const stepSimulation = useSimState((s) => s.stepSimulation);

    // Track container dimensions
    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        const updateSize = () => {
            setViewport({
                width: el.clientWidth || 900,
                height: el.clientHeight || 500,
            });
        };
        updateSize();
        const observer = new ResizeObserver(updateSize);
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    // Physics animation loop
    useEffect(() => {
        if (status !== "running") return;
        let rafId = 0;
        let lastTime = performance.now();

        const loop = (now: number) => {
            const rawDt = (now - lastTime) / 1000;
            lastTime = now;
            // Clamp dt to avoid huge jumps when tab is backgrounded
            const dt = Math.min(rawDt, 0.05);
            stepSimulation(dt);
            rafId = requestAnimationFrame(loop);
        };

        rafId = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(rafId);
    }, [status, stepSimulation]);

    // Compute camera transform (world meters -> screen pixels)
    const groundMarginPx = 46;
    const usableHeight = Math.max(100, viewport.height - groundMarginPx - 30);

    let metersPerPixel: number;
    let cameraCenterX: number;
    let groundScreenY: number;

    if (cameraMode === "follow" && telemetry.hasLiftedOff) {
        metersPerPixel = Math.max(0.8, Math.min(8, 250 / usableHeight));
        cameraCenterX = telemetry.position.x;
        // Keep rocket near vertical center, or clamp so ground stays at bottom when near ground
        const desiredGroundY = viewport.height * 0.55 + telemetry.position.y / metersPerPixel;
        groundScreenY = Math.max(viewport.height - groundMarginPx, desiredGroundY);
    } else {
        // Overview mode: fit entire trajectory & flat plane
        const maxAlt = Math.max(160, telemetry.maxAltitude * 1.2, telemetry.altitude * 1.2);
        let minX = 0;
        let maxX = 0;
        for (const pt of trajectory) {
            if (pt.x < minX) minX = pt.x;
            if (pt.x > maxX) maxX = pt.x;
        }
        const spanX = Math.max(200, (maxX - minX) * 1.35);
        const mppY = maxAlt / usableHeight;
        const mppX = spanX / Math.max(200, viewport.width - 120);
        metersPerPixel = Math.max(mppY, mppX);
        cameraCenterX = (minX + maxX) / 2;
        groundScreenY = viewport.height - groundMarginPx;
    }

    const worldToScreen = (wx: number, wy: number) => ({
        x: viewport.width / 2 + (wx - cameraCenterX) / metersPerPixel,
        y: groundScreenY - wy / metersPerPixel,
    });

    const rocketScreen = worldToScreen(telemetry.position.x, telemetry.position.y);

    // Draw background sky, stars, grid, ground plane, launchpad, and trajectory
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const dpr = window.devicePixelRatio || 1;
        canvas.width = viewport.width * dpr;
        canvas.height = viewport.height * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const w = viewport.width;
        const h = viewport.height;

        // Sky gradient based on rocket altitude (transitions toward space above 15km)
        const spaceFactor = Math.min(1, telemetry.altitude / 35000);
        const skyTop = `rgb(${Math.round(15 * (1 - spaceFactor) + 5 * spaceFactor)}, ${Math.round(
            42 * (1 - spaceFactor) + 8 * spaceFactor
        )}, ${Math.round(88 * (1 - spaceFactor) + 20 * spaceFactor)})`;
        const skyBot = `rgb(${Math.round(58 * (1 - spaceFactor) + 12 * spaceFactor)}, ${Math.round(
            104 * (1 - spaceFactor) + 22 * spaceFactor
        )}, ${Math.round(145 * (1 - spaceFactor) + 45 * spaceFactor)})`;

        const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
        skyGrad.addColorStop(0, skyTop);
        skyGrad.addColorStop(1, skyBot);
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, w, h);

        // Stars at high altitude
        if (spaceFactor > 0.15) {
            ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.85, (spaceFactor - 0.15) * 1.1)})`;
            for (let i = 0; i < 65; i++) {
                const sx = ((i * 197 + 31) % 997) / 997 * w;
                const sy = ((i * 313 + 73) % 991) / 991 * Math.min(h, groundScreenY);
                const r = (i % 3 === 0) ? 1.5 : 1;
                ctx.beginPath();
                ctx.arc(sx, sy, r, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Altitude & Downrange grid lines
        const visibleAltRange = groundScreenY * metersPerPixel;
        const altStep = niceStep(visibleAltRange, 5);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
        ctx.fillStyle = "rgba(220, 238, 255, 0.55)";
        ctx.font = "11px monospace";
        ctx.lineWidth = 1;

        for (let alt = altStep; alt < visibleAltRange + altStep; alt += altStep) {
            const sy = groundScreenY - alt / metersPerPixel;
            if (sy < 12 || sy > groundScreenY - 10) continue;
            ctx.beginPath();
            ctx.moveTo(0, sy);
            ctx.lineTo(w, sy);
            ctx.stroke();
            ctx.fillText(formatDistance(alt), 10, sy - 4);
        }

        const toScreen = (wx: number, wy: number) => ({
            x: w / 2 + (wx - cameraCenterX) / metersPerPixel,
            y: groundScreenY - wy / metersPerPixel,
        });

        // Trajectory path
        if (trajectory.length > 1) {
            ctx.save();
            ctx.beginPath();
            for (let i = 0; i < trajectory.length; i++) {
                const pt = toScreen(trajectory[i].x, trajectory[i].y);
                if (i === 0) ctx.moveTo(pt.x, pt.y);
                else ctx.lineTo(pt.x, pt.y);
            }
            ctx.strokeStyle = "rgba(255, 213, 79, 0.85)";
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 4]);
            ctx.stroke();
            ctx.restore();
        }

        // Flat Ground Plane (y <= 0)
        if (groundScreenY < h) {
            const groundGrad = ctx.createLinearGradient(0, groundScreenY, 0, h);
            groundGrad.addColorStop(0, "#2e5c38");
            groundGrad.addColorStop(0.25, "#23422b");
            groundGrad.addColorStop(1, "#18281c");
            ctx.fillStyle = groundGrad;
            ctx.fillRect(0, groundScreenY, w, h - groundScreenY);

            // Ground horizon line
            ctx.strokeStyle = "#68b67b";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(0, groundScreenY);
            ctx.lineTo(w, groundScreenY);
            ctx.stroke();

            // Downrange distance ticks along the flat plane
            const visibleWidthMeters = w * metersPerPixel;
            const xStep = niceStep(visibleWidthMeters, 6);
            const startX = Math.floor((cameraCenterX - visibleWidthMeters / 2) / xStep) * xStep;
            const endX = cameraCenterX + visibleWidthMeters / 2;

            ctx.fillStyle = "rgba(220, 238, 255, 0.7)";
            ctx.font = "11px monospace";
            for (let wx = startX; wx <= endX; wx += xStep) {
                const sx = w / 2 + (wx - cameraCenterX) / metersPerPixel;
                if (sx < 20 || sx > w - 35) continue;
                ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(sx, groundScreenY);
                ctx.lineTo(sx, groundScreenY + 6);
                ctx.stroke();
                ctx.fillText(formatDistance(wx), sx - 14, groundScreenY + 20);
            }

            // Launchpad platform at x = 0 (scaled in world meters)
            const padScreen = toScreen(0, 0);
            const pxPerMeter = 1 / metersPerPixel;
            const upperW = Math.max(2, 22 * pxPerMeter);
            const lowerW = Math.max(3, 28 * pxPerMeter);
            const upperH = Math.max(1, 2.4 * pxPerMeter);
            const lowerH = Math.max(1, 2.0 * pxPerMeter);
            const towerH = 20 * pxPerMeter;

            if (padScreen.x > -lowerW && padScreen.x < w + lowerW) {
                ctx.fillStyle = "#546e7a";
                ctx.fillRect(padScreen.x - upperW / 2, groundScreenY - upperH, upperW, upperH);
                ctx.fillStyle = "#37474f";
                ctx.fillRect(padScreen.x - lowerW / 2, groundScreenY, lowerW, lowerH);

                // Launch tower mast
                if (towerH >= 2) {
                    const towerX = padScreen.x - 9 * pxPerMeter;
                    const towerArmX = padScreen.x - 4 * pxPerMeter;
                    ctx.strokeStyle = "#78909c";
                    ctx.lineWidth = Math.max(0.75, Math.min(2.5, 0.8 * pxPerMeter));
                    ctx.beginPath();
                    ctx.moveTo(towerX, groundScreenY - upperH);
                    ctx.lineTo(towerX, groundScreenY - towerH);
                    ctx.lineTo(towerArmX, groundScreenY - towerH);
                    ctx.stroke();
                }
            }
        }
    }, [viewport, telemetry, trajectory, cameraCenterX, groundScreenY, metersPerPixel]);

    const fuelPercent = fuelMass > 0 ? Math.max(0, Math.min(100, (telemetry.remainingFuel / fuelMass) * 100)) : 0;
    const accelMag = Math.hypot(telemetry.acceleration.x, telemetry.acceleration.y);
    const gForce = gravity > 0 ? accelMag / gravity : 0;

    const statusLabel =
        status === "idle"
            ? "READY ON PAD"
            : status === "paused"
            ? "PAUSED"
            : status === "landed"
            ? "TOUCHDOWN"
            : telemetry.isThrusting
            ? "POWERED FLIGHT"
            : telemetry.velocity.y >= 0
            ? "COASTING"
            : "DESCENDING";

    const statusColor =
        status === "idle"
            ? "#90caf9"
            : status === "paused"
            ? "#ffd54f"
            : status === "landed"
            ? "#81c784"
            : telemetry.isThrusting
            ? "#ff8a65"
            : "#4fc3f7";

    return (
        <div
            ref={containerRef}
            style={{
                borderWidth: 1,
                width: "80vw",
                height: "65vh",
                minHeight: "380px",
                borderStyle: "solid",
                margin: "10px auto 0 auto",
                borderColor: "rgb(134, 162, 185)",
                backgroundColor: "#0d1b2a",
                borderRadius: "6px",
                position: "relative",
                overflow: "hidden",
                fontFamily: "monospace",
            }}
        >
            <canvas
                ref={canvasRef}
                style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    display: "block",
                }}
            />

            <Rocket
                screenX={rocketScreen.x}
                screenY={rocketScreen.y}
                orientationDeg={telemetry.orientationDeg}
                isThrusting={telemetry.isThrusting}
                thrustIntensity={thrustForce > 0 ? Math.min(1.5, Math.max(0.6, thrustForce / 120000)) : 0}
            />

            {/* Top-Left Telemetry HUD */}
            <div
                style={{
                    position: "absolute",
                    top: "12px",
                    left: "12px",
                    backgroundColor: "rgba(15, 23, 42, 0.78)",
                    border: "1px solid rgba(134, 162, 185, 0.4)",
                    borderRadius: "6px",
                    padding: "10px 14px",
                    color: "#e2e8f0",
                    fontSize: "12px",
                    lineHeight: "1.55",
                    minWidth: "215px",
                    backdropFilter: "blur(4px)",
                    zIndex: 20,
                }}
            >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                    <span style={{ fontWeight: "bold", color: statusColor }}>{statusLabel}</span>
                    <span style={{ color: "#94a3b8" }}>T+ {telemetry.timeElapsed.toFixed(1)}s</span>
                </div>
                <div>Altitude: <span style={{ color: "#4ade80" }}>{formatDistance(telemetry.altitude)}</span></div>
                <div>Downrange: <span style={{ color: "#4ade80" }}>{formatDistance(telemetry.position.x)}</span></div>
                <div>Speed: <span style={{ color: "#38bdf8" }}>{telemetry.totalVelocity.toFixed(1)} m/s</span></div>
                <div>
                    Vx / Vy:{" "}
                    <span style={{ color: "#cbd5e1" }}>
                        {telemetry.velocity.x.toFixed(1)} / {telemetry.velocity.y.toFixed(1)} m/s
                    </span>
                </div>
                <div>
                    Accel: <span style={{ color: "#fbbf24" }}>{accelMag.toFixed(1)} m/s² ({gForce.toFixed(2)} g)</span>
                </div>
                <div style={{ marginTop: "6px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px" }}>
                        <span>Fuel</span>
                        <span>{telemetry.remainingFuel.toFixed(0)} kg ({fuelPercent.toFixed(0)}%)</span>
                    </div>
                    <div
                        style={{
                            width: "100%",
                            height: "6px",
                            backgroundColor: "#334155",
                            borderRadius: "3px",
                            marginTop: "3px",
                            overflow: "hidden",
                        }}
                    >
                        <div
                            style={{
                                width: `${fuelPercent}%`,
                                height: "100%",
                                backgroundColor: fuelPercent > 20 ? "#22c55e" : "#ef4444",
                                transition: "width 0.08s linear",
                            }}
                        />
                    </div>
                </div>
            </div>

            {/* Top-Right Flight Summary & Camera Toggle */}
            <div
                style={{
                    position: "absolute",
                    top: "12px",
                    right: "12px",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-end",
                    gap: "8px",
                    zIndex: 20,
                }}
            >
                <div
                    style={{
                        backgroundColor: "rgba(15, 23, 42, 0.78)",
                        border: "1px solid rgba(134, 162, 185, 0.4)",
                        borderRadius: "6px",
                        padding: "8px 12px",
                        color: "#e2e8f0",
                        fontSize: "12px",
                        lineHeight: "1.5",
                        backdropFilter: "blur(4px)",
                    }}
                >
                    <div>Apogee: <span style={{ color: "#facc15" }}>{formatDistance(telemetry.maxAltitude)}</span></div>
                    <div>Max Speed: <span style={{ color: "#38bdf8" }}>{telemetry.maxVelocity.toFixed(1)} m/s</span></div>
                    <div>Air Density: <span style={{ color: "#cbd5e1" }}>{telemetry.airDensityAtAltitude.toFixed(3)} kg/m³</span></div>
                    <div>Drag: <span style={{ color: "#f87171" }}>{(telemetry.dragForce / 1000).toFixed(2)} kN</span></div>
                </div>

                <button
                    type="button"
                    onClick={() => setCameraMode((m) => (m === "overview" ? "follow" : "overview"))}
                    style={{
                        padding: "6px 10px",
                        fontSize: "11px",
                        fontFamily: "monospace",
                        fontWeight: "bold",
                        color: "#ffffff",
                        backgroundColor: "rgba(30, 41, 59, 0.85)",
                        border: "1px solid rgba(148, 163, 184, 0.5)",
                        borderRadius: "4px",
                        cursor: "pointer",
                    }}
                >
                    Camera: {cameraMode === "overview" ? "Overview" : "Follow Rocket"}
                </button>
            </div>
        </div>
    );
}
