export interface RocketProps {
    screenX: number;
    screenY: number;
    orientationDeg: number;
    isThrusting: boolean;
    thrustIntensity?: number;
}

export default function Rocket({
    screenX,
    screenY,
    orientationDeg,
    isThrusting,
    thrustIntensity = 1,
}: RocketProps) {
    // Physics angle: 90° is straight up (+y), 0° is right (+x).
    // CSS rotate: 0° is straight up, +90° is right.
    const cssRotation = 90 - orientationDeg;
    const flameScale = isThrusting ? Math.min(1.5, Math.max(0.5, thrustIntensity)) : 0;

    return (
        <div
            style={{
                position: 'absolute',
                left: `${screenX}px`,
                top: `${screenY}px`,
                transform: `translate(-50%, -100%) rotate(${cssRotation}deg)`,
                transformOrigin: '50% 100%',
                pointerEvents: 'none',
                zIndex: 10,
                willChange: 'transform, left, top',
            }}
        >
            <svg
                width="36"
                height="72"
                viewBox="0 0 36 72"
                style={{ overflow: 'visible', display: 'block' }}
            >
                <defs>
                    <linearGradient id="bodyGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#cfd8dc" />
                        <stop offset="45%" stopColor="#ffffff" />
                        <stop offset="100%" stopColor="#90a4ae" />
                    </linearGradient>
                    <linearGradient id="flameOuter" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stopColor="#ffeb3b" />
                        <stop offset="50%" stopColor="#ff9800" />
                        <stop offset="100%" stopColor="#ff3d00" stopOpacity="0" />
                    </linearGradient>
                    <linearGradient id="flameInner" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stopColor="#ffffff" />
                        <stop offset="70%" stopColor="#fff176" />
                        <stop offset="100%" stopColor="#ff9800" stopOpacity="0" />
                    </linearGradient>
                </defs>

                {/* Exhaust Flame Plume */}
                {isThrusting && (
                    <g
                        transform={`translate(18, 68) scale(1, ${flameScale})`}
                        style={{ transformOrigin: '18px 68px' }}
                    >
                        <path
                            d="M -6 0 Q 0 34 0 38 Q 0 34 6 0 Z"
                            fill="url(#flameOuter)"
                        >
                            <animate
                                attributeName="d"
                                values="M -6 0 Q -2 32 0 38 Q 2 32 6 0 Z;M -7 0 Q -3 38 0 44 Q 3 38 7 0 Z;M -5 0 Q -1 28 0 34 Q 1 28 5 0 Z;M -6 0 Q -2 32 0 38 Q 2 32 6 0 Z"
                                dur="0.16s"
                                repeatCount="indefinite"
                            />
                        </path>
                        <path
                            d="M -3 0 Q 0 20 0 24 Q 0 20 3 0 Z"
                            fill="url(#flameInner)"
                        >
                            <animate
                                attributeName="d"
                                values="M -3 0 Q -1 18 0 22 Q 1 18 3 0 Z;M -4 0 Q -1 22 0 26 Q 1 22 4 0 Z;M -3 0 Q -1 18 0 22 Q 1 18 3 0 Z"
                                dur="0.12s"
                                repeatCount="indefinite"
                            />
                        </path>
                    </g>
                )}

                {/* Left & Right Fins */}
                <path d="M 10 48 L 2 64 L 10 62 Z" fill="#c62828" />
                <path d="M 26 48 L 34 64 L 26 62 Z" fill="#b71c1c" />

                {/* Engine Nozzle */}
                <path d="M 13 62 L 11 69 L 25 69 L 23 62 Z" fill="#37474f" />

                {/* Main Fuselage */}
                <path
                    d="M 10 22 L 10 62 L 26 62 L 26 22 Z"
                    fill="url(#bodyGrad)"
                />

                {/* Nose Cone */}
                <path
                    d="M 18 2 C 13 10 10 17 10 22 L 26 22 C 26 17 23 10 18 2 Z"
                    fill="#d32f2f"
                />

                {/* Accent Stripe & Porthole */}
                <rect x="10" y="54" width="16" height="4" fill="#d32f2f" />
                <circle cx="18" cy="34" r="4" fill="#263238" stroke="#90a4ae" strokeWidth="1.2" />
                <circle cx="17" cy="33" r="1.3" fill="#81d4fa" opacity="0.8" />
            </svg>
        </div>
    );
}
