import {
  MaterialPaletteId,
  getPieceTonesForMaterial,
  mulberry32,
} from '../game/themes';

interface WoodDefsProps {
  idPrefix: string;
  material?: MaterialPaletteId;
  isDarkCavity?: boolean;
}

/**
 * Deterministic procedural SVG hardwood & material definitions:
 * - Organic cathedral grain arches, elliptical knots, and fine longitudinal fibers
 *   for natural wood, classic stained wood, sunset, pastel, and marshmallow palettes.
 * - Distinct marble veining, Iznik tile, magma fissure, stained-glass, and brushed metal patterns.
 * - Shared deep recessed pocket inner-shadow filter + contact/seated/lifted block shadows.
 */
export function WoodDefs({ idPrefix, material = 'natural', isDarkCavity = true }: WoodDefsProps) {
  const tones = getPieceTonesForMaterial(material);
  const isWoodLike =
    material === 'natural' ||
    material === 'classic' ||
    material === 'sunset' ||
    material === 'pastel' ||
    material === 'marshmallow';

  return (
    <defs>
      {tones.map((tone, idx) => {
        const rng = mulberry32((idx + 1) * 9173 + material.length * 313);
        const knotX = 0.55 + rng() * 1.45;
        const knotY = 0.36 + rng() * 0.54;
        const knotRx = 0.22 + rng() * 0.14;
        const knotRy = 0.068 + rng() * 0.038;
        const w1 = 0.11 + rng() * 0.07;
        const w2 = 0.34 + rng() * 0.07;
        const w3 = 0.62 + rng() * 0.07;
        const w4 = 0.88 + rng() * 0.07;
        // Per-species subtle grain orientation so every plank feels individually milled
        const grainAngle = [-6, 4, -2, 8, -9, 3, -4, 6, -3, 5][idx % 10];
        const grainDarkAlpha =
          material === 'pastel' || material === 'marshmallow'
            ? 0.14
            : 0.26 + rng() * 0.08; // 0.26..0.34
        const grainLightAlpha =
          material === 'pastel' || material === 'marshmallow'
            ? 0.1
            : 0.18 + rng() * 0.06; // 0.18..0.24

        return (
          <g key={`${material}-${idx}`}>
            {/* Matte oiled hardwood face gradient — calm top-left 45° light source */}
            <linearGradient
              id={`${idPrefix}-wood-grad-${idx}`}
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stopColor={tone.fill} />
              <stop offset="62%" stopColor={tone.fill} />
              <stop offset="100%" stopColor={tone.fillMid} />
            </linearGradient>

            {/* Fine matte satin chamfer edge highlight (zero plastic gloss) */}
            <linearGradient
              id={`${idPrefix}-bevel-grad-${idx}`}
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stopColor={tone.highlight} stopOpacity="0.62" />
              <stop offset="42%" stopColor={tone.highlight} stopOpacity="0.16" />
              <stop offset="60%" stopColor={tone.edge} stopOpacity="0.34" />
              <stop offset="100%" stopColor={tone.stroke} stopOpacity="0.54" />
            </linearGradient>

            {/* Deterministic wood grain / material texture locked in local piece space */}
            <pattern
              id={`${idPrefix}-wood-grain-${idx}`}
              width="2.6"
              height="1.25"
              patternUnits="userSpaceOnUse"
              patternTransform={isWoodLike || material === 'metallic' ? `rotate(${grainAngle})` : undefined}
            >
              {isWoodLike ? (
                <>
                  {/* Dark growth rings curving organically around knot */}
                  <path
                    d={`M0 ${w1} C${knotX * 0.45} ${w1 - 0.045}, ${knotX - knotRx * 1.6} ${knotY - knotRy * 2.2}, ${knotX} ${knotY - knotRy * 2.15} C${knotX + knotRx * 1.6} ${knotY - knotRy * 2.2}, ${knotX + 0.65} ${w1 + 0.045}, 2.6 ${w1}`}
                    fill="none"
                    stroke={tone.stroke}
                    strokeOpacity={grainDarkAlpha}
                    strokeWidth="0.022"
                  />
                  <path
                    d={`M0 ${w2} C${knotX * 0.42} ${w2 - 0.05}, ${knotX - knotRx * 1.85} ${knotY - knotRy * 1.25}, ${knotX} ${knotY - knotRy * 1.2} C${knotX + knotRx * 1.85} ${knotY - knotRy * 1.25}, ${knotX + 0.72} ${w2 + 0.05}, 2.6 ${w2}`}
                    fill="none"
                    stroke={tone.stroke}
                    strokeOpacity={grainDarkAlpha * 0.9}
                    strokeWidth="0.018"
                  />
                  <ellipse
                    cx={knotX}
                    cy={knotY}
                    rx={knotRx}
                    ry={knotRy}
                    fill="none"
                    stroke={tone.stroke}
                    strokeOpacity={grainDarkAlpha * 0.88}
                    strokeWidth="0.018"
                  />
                  <ellipse
                    cx={knotX}
                    cy={knotY}
                    rx={knotRx * 0.52}
                    ry={knotRy * 0.52}
                    fill="none"
                    stroke={tone.stroke}
                    strokeOpacity={grainDarkAlpha * 0.72}
                    strokeWidth="0.015"
                  />
                  <path
                    d={`M0 ${w3} C${knotX * 0.46} ${w3 + 0.05}, ${knotX - knotRx * 1.75} ${knotY + knotRy * 1.35}, ${knotX} ${knotY + knotRy * 1.4} C${knotX + knotRx * 1.75} ${knotY + knotRy * 1.35}, ${knotX + 0.78} ${w3 - 0.04}, 2.6 ${w3}`}
                    fill="none"
                    stroke={tone.stroke}
                    strokeOpacity={grainDarkAlpha * 0.84}
                    strokeWidth="0.018"
                  />
                  <path
                    d={`M0 ${w4} C0.65 ${w4 + 0.04}, 1.45 ${w4 - 0.045}, 2.05 ${w4 + 0.03} C2.3 ${w4 + 0.04}, 2.45 ${w4 + 0.01}, 2.6 ${w4}`}
                    fill="none"
                    stroke={tone.stroke}
                    strokeOpacity={grainDarkAlpha * 0.78}
                    strokeWidth="0.016"
                  />
                  {/* Soft light earlywood grain bands & horizontal fibers */}
                  <path
                    d={`M0 ${(w1 + w2) * 0.5} Q${knotX * 0.7} ${(w1 + w2) * 0.5 - 0.028}, 2.6 ${(w1 + w2) * 0.5 + 0.02}`}
                    fill="none"
                    stroke={tone.highlight}
                    strokeOpacity={grainLightAlpha}
                    strokeWidth="0.016"
                  />
                  <path
                    d={`M0 ${(w2 + w3) * 0.52} Q${knotX * 1.1} ${(w2 + w3) * 0.52 + 0.036}, 2.6 ${(w2 + w3) * 0.52 - 0.02}`}
                    fill="none"
                    stroke={tone.highlight}
                    strokeOpacity={grainLightAlpha}
                    strokeWidth="0.015"
                  />
                  <path
                    d={`M0 ${w3 + 0.14} Q1.3 ${w3 + 0.11}, 2.6 ${w3 + 0.14}`}
                    fill="none"
                    stroke={tone.stroke}
                    strokeOpacity={grainLightAlpha * 0.78}
                    strokeWidth="0.011"
                  />
                  <path
                    d={`M0 ${w1 + 0.1} Q1.3 ${w1 + 0.085}, 2.6 ${w1 + 0.11}`}
                    fill="none"
                    stroke={tone.stroke}
                    strokeOpacity={grainLightAlpha * 0.65}
                    strokeWidth="0.009"
                  />
                  <path
                    d={`M0 ${w4 + 0.12} Q1.3 ${w4 + 0.135}, 2.6 ${w4 + 0.11}`}
                    fill="none"
                    stroke={tone.highlight}
                    strokeOpacity={grainLightAlpha * 0.8}
                    strokeWidth="0.01"
                  />
                  {/* Ultra-fine deterministic wood pore / vessel flecks (60fps, zero feTurbulence bloat) */}
                  {Array.from({ length: 14 }, (_, pi) => {
                    const px = rng() * 2.42;
                    const py = 0.06 + rng() * 1.12;
                    const plen = 0.055 + rng() * 0.14;
                    const isLightPore = pi % 4 === 0;
                    return (
                      <line
                        key={`pore-${pi}`}
                        x1={px}
                        y1={py}
                        x2={px + plen}
                        y2={py + (rng() - 0.5) * 0.012}
                        stroke={isLightPore ? tone.highlight : tone.stroke}
                        strokeOpacity={isLightPore ? 0.075 : 0.095}
                        strokeWidth={0.008}
                        strokeLinecap="round"
                      />
                    );
                  })}
                </>
              ) : material === 'marble' ? (
                <>
                  <path
                    d={`M0 ${w1} C0.65 ${w2}, 1.35 ${w1 - 0.05}, 2.05 ${w3} C2.3 ${w3 + 0.04}, 2.48 ${w2}, 2.6 ${w1}`}
                    fill="none"
                    stroke={tone.highlight}
                    strokeOpacity="0.46"
                    strokeWidth="0.028"
                  />
                  <path
                    d={`M0 ${w3} C0.65 ${w4}, 1.7 ${w2}, 2.6 ${w3}`}
                    fill="none"
                    stroke={tone.stroke}
                    strokeOpacity="0.28"
                    strokeWidth="0.016"
                  />
                  <path
                    d={`M0.2 ${w2} L1.1 ${w3} L1.9 ${w2} L2.55 ${w4}`}
                    fill="none"
                    stroke={tone.stroke}
                    strokeOpacity="0.16"
                    strokeWidth="0.009"
                  />
                </>
              ) : material === 'iznik' ? (
                (() => {
                  const isLightTile = idx === 0;
                  const petalFill = isLightTile ? '#E89B82' : '#FFFFFF';
                  const petalFillAlpha = isLightTile ? 0.62 : 0.22;
                  const lineStroke = isLightTile ? '#4E77A8' : '#FFFFFF';
                  const lineAlpha = isLightTile ? 0.68 : 0.5;
                  const vineAlpha = isLightTile ? 0.28 : 0.22;
                  return (
                    <>
                      {/* Delicate curved connecting vine arcs across the glaze */}
                      <path
                        d="M0 0.62 Q0.65 0.34, 1.3 0.62 T2.6 0.62 M0.65 0 Q0.92 0.62, 0.65 1.25 M1.95 0 Q1.68 0.62, 1.95 1.25"
                        fill="none"
                        stroke={lineStroke}
                        strokeOpacity={vineAlpha}
                        strokeWidth="0.022"
                        strokeLinecap="round"
                      />
                      {/* Subtle kiln-fired glaze bubble rings */}
                      <circle cx="0.22" cy="0.25" r="0.09" fill="none" stroke={lineStroke} strokeOpacity="0.11" strokeWidth="0.015" />
                      <circle cx="1.52" cy="1.02" r="0.08" fill="none" stroke={lineStroke} strokeOpacity="0.1" strokeWidth="0.014" />
                      {/* Stylized 3-petal İznik Tulip (Lale) */}
                      <g transform="translate(0.65 0.62)">
                        <path
                          d="M0 0.24 C-0.19 0.21, -0.23 -0.04, -0.17 -0.2 L-0.06 -0.07 L0 -0.26 L0.06 -0.07 L0.17 -0.2 C0.23 -0.04, 0.19 0.21, 0 0.24 Z"
                          fill={petalFill}
                          fillOpacity={petalFillAlpha}
                          stroke={lineStroke}
                          strokeOpacity={lineAlpha}
                          strokeWidth="0.028"
                          strokeLinejoin="round"
                        />
                        <circle cx="0" cy="0.06" r="0.042" fill={isLightTile ? '#C84E3B' : '#FFFFFF'} fillOpacity="0.45" />
                      </g>
                      {/* Stylized 5-petal İznik Blossom (Çiçek) */}
                      <g transform="translate(1.95 0.62)">
                        {[0, 72, 144, 216, 288].map((ang) => (
                          <ellipse
                            key={ang}
                            cx="0"
                            cy="-0.145"
                            rx="0.068"
                            ry="0.115"
                            transform={`rotate(${ang})`}
                            fill={isLightTile ? '#FFFFFF' : '#FFFFFF'}
                            fillOpacity={isLightTile ? 0.45 : 0.12}
                            stroke={lineStroke}
                            strokeOpacity={lineAlpha}
                            strokeWidth="0.026"
                          />
                        ))}
                        <circle cx="0" cy="0" r="0.056" fill={isLightTile ? '#E5A287' : '#FFFFFF'} fillOpacity={isLightTile ? 0.8 : 0.34} stroke={lineStroke} strokeOpacity={lineAlpha * 0.8} strokeWidth="0.02" />
                      </g>
                    </>
                  );
                })()
              ) : material === 'magma' ? (
                <>
                  <path
                    d={`M0 ${w2} L0.75 ${w1} L1.6 ${w3} L2.6 ${w2}`}
                    fill="none"
                    stroke={tone.highlight}
                    strokeOpacity="0.42"
                    strokeWidth="0.03"
                  />
                  <path
                    d={`M0 ${w4} L0.95 ${w3} L1.9 ${w4} L2.6 ${w4}`}
                    fill="none"
                    stroke={tone.stroke}
                    strokeOpacity="0.32"
                    strokeWidth="0.02"
                  />
                </>
              ) : material === 'stained' ? (
                <>
                  {/* Yumuşak fasetli vitray cam kırılma yüzeyleri (çizik X hatları yerine) */}
                  <polygon
                    points="0,0 1.3,0 0.65,0.625"
                    fill={tone.highlight}
                    fillOpacity="0.11"
                  />
                  <polygon
                    points="1.3,0 2.6,0 1.95,0.625"
                    fill={tone.stroke}
                    fillOpacity="0.08"
                  />
                  <polygon
                    points="0.65,0.625 1.3,0 1.95,0.625 1.3,1.25"
                    fill={tone.highlight}
                    fillOpacity="0.075"
                  />
                  <polygon
                    points="0,1.25 0.65,0.625 1.3,1.25"
                    fill={tone.stroke}
                    fillOpacity="0.09"
                  />
                  <polygon
                    points="1.3,1.25 1.95,0.625 2.6,1.25"
                    fill={tone.highlight}
                    fillOpacity="0.09"
                  />
                  <polygon
                    points="0,0 0.65,0.625 0,1.25"
                    fill={tone.fillMid}
                    fillOpacity="0.14"
                  />
                  <polygon
                    points="2.6,0 2.6,1.25 1.95,0.625"
                    fill={tone.fillMid}
                    fillOpacity="0.14"
                  />
                  <path
                    d="M0 0.625 Q0.65 0.48, 1.3 0.625 T2.6 0.625"
                    fill="none"
                    stroke={tone.highlight}
                    strokeOpacity="0.14"
                    strokeWidth="0.012"
                  />
                </>
              ) : (
                <>
                  <path
                    d={`M0 ${w1} C0.7 ${w1 - 0.035}, 1.85 ${w1 + 0.035}, 2.6 ${w1}`}
                    fill="none"
                    stroke={tone.highlight}
                    strokeOpacity="0.16"
                    strokeWidth="0.018"
                  />
                  <path
                    d={`M0 ${w2} C0.8 ${w2 + 0.03}, 1.7 ${w2 - 0.03}, 2.6 ${w2}`}
                    fill="none"
                    stroke={tone.stroke}
                    strokeOpacity="0.11"
                    strokeWidth="0.012"
                  />
                  <path
                    d={`M0 ${w3} C0.65 ${w3 - 0.025}, 1.95 ${w3 + 0.03}, 2.6 ${w3}`}
                    fill="none"
                    stroke={tone.highlight}
                    strokeOpacity="0.15"
                    strokeWidth="0.016"
                  />
                  <path
                    d={`M0 ${w4} C0.9 ${w4 + 0.028}, 1.65 ${w4 - 0.025}, 2.6 ${w4}`}
                    fill="none"
                    stroke={tone.stroke}
                    strokeOpacity="0.1"
                    strokeWidth="0.011"
                  />
                </>
              )}
            </pattern>
          </g>
        );
      })}

      {/* Subtle matte oiled wood/stone falloff across top surface (no glossy resin sheen) */}
      <linearGradient id={`${idPrefix}-varnish-sheen`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FFFBF0" stopOpacity="0.09" />
        <stop offset="50%" stopColor="#FFFBF0" stopOpacity="0.0" />
        <stop offset="100%" stopColor="#120802" stopOpacity="0.13" />
      </linearGradient>

      {/* Dark/light milled cavity floor wood grain (seamless tile edges) */}
      <pattern
        id={`${idPrefix}-cavity-grain`}
        width="3.6"
        height="1.6"
        patternUnits="userSpaceOnUse"
      >
        <path
          d="M0 0.28 C0.9 0.16, 1.8 0.4, 2.7 0.24 C3.15 0.18, 3.4 0.26, 3.6 0.28 M0 0.78 C1.0 0.9, 1.9 0.66, 2.8 0.82 C3.2 0.88, 3.4 0.8, 3.6 0.78 M0 1.3 C0.9 1.18, 2.0 1.42, 2.9 1.26 C3.25 1.2, 3.45 1.28, 3.6 1.3"
          fill="none"
          stroke={isDarkCavity ? '#FFE8C6' : '#FFFFFF'}
          strokeOpacity={isDarkCavity ? '0.028' : '0.18'}
          strokeWidth="0.02"
        />
        <path
          d="M0 0.52 C1.1 0.62, 2.1 0.42, 3.0 0.54 C3.3 0.58, 3.45 0.53, 3.6 0.52 M0 1.05 C0.8 0.95, 1.9 1.16, 2.8 1.02 C3.2 0.96, 3.45 1.04, 3.6 1.05"
          fill="none"
          stroke={isDarkCavity ? '#000000' : '#243448'}
          strokeOpacity={isDarkCavity ? '0.2' : '0.045'}
          strokeWidth="0.02"
        />
      </pattern>

      {/* Sunken carved pit floor gradient: gentle shadow under top-left rim, natural bounce toward bottom-right */}
      <linearGradient id={`${idPrefix}-pocket-floor-grad`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#040404" stopOpacity={isDarkCavity ? '0.34' : '0.24'} />
        <stop offset="56%" stopColor="#050505" stopOpacity={isDarkCavity ? '0.14' : '0.09'} />
        <stop offset="100%" stopColor={isDarkCavity ? '#FFEED2' : '#FFFFFF'} stopOpacity={isDarkCavity ? '0.03' : '0.07'} />
      </linearGradient>

      {/* Refined CNC milled pocket rim gradient: recessed top-left overhang, warm champagne/slate bottom-right bevel */}
      <linearGradient id={`${idPrefix}-pocket-rim`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor={isDarkCavity ? '#9B8053' : '#243445'} stopOpacity={isDarkCavity ? '0.46' : '0.58'} />
        <stop offset="48%" stopColor={isDarkCavity ? '#C9A86C' : '#3E5266'} stopOpacity={isDarkCavity ? '0.58' : '0.62'} />
        <stop offset="100%" stopColor={isDarkCavity ? '#F4DFB2' : '#EDF2F7'} stopOpacity={isDarkCavity ? '0.84' : '0.72'} />
      </linearGradient>

      {/* Crisp top-left overhang shadow + subtle perimeter AO cast into sunken pit floor */}
      <filter id={`${idPrefix}-pocket-depth`} x="-6%" y="-6%" width="114%" height="114%">
        <feComponentTransfer in="SourceAlpha">
          <feFuncA type="table" tableValues="1 0" />
        </feComponentTransfer>
        <feGaussianBlur stdDeviation="0.075" result="blurred" />
        <feOffset in="blurred" dx="0.045" dy="0.065" result="offsetBlur" />
        <feFlood floodColor="#040504" floodOpacity={isDarkCavity ? '0.52' : '0.35'} result="shadowColor" />
        <feComposite in="shadowColor" in2="offsetBlur" operator="in" result="innerShadow" />
        <feComposite in="innerShadow" in2="SourceAlpha" operator="in" />
      </filter>

      {/* Grounded solid-wood contact shadow & elevated lift shadows */}
      <filter id={`${idPrefix}-shadow-seated`} x="-6%" y="-6%" width="114%" height="116%">
        <feDropShadow dx="0.006" dy="0.014" stdDeviation="0.018" floodColor="#080301" floodOpacity="0.44" />
      </filter>

      <filter id={`${idPrefix}-shadow-rest`} x="-10%" y="-10%" width="124%" height="128%">
        <feDropShadow dx="0.048" dy="0.098" stdDeviation="0.065" floodColor="#060200" floodOpacity="0.55" />
      </filter>

      <filter id={`${idPrefix}-shadow-lift`} x="-18%" y="-18%" width="144%" height="150%">
        <feDropShadow dx="0.1" dy="0.22" stdDeviation="0.14" floodColor="#040100" floodOpacity="0.64" />
      </filter>
    </defs>
  );
}
