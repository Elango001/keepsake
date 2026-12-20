import type { OccasionType } from "../lib/api";

interface Props {
  occasion: OccasionType;
  compact?: boolean;
}

export function OccasionScene({ occasion, compact = false }: Props) {
  return (
    <div
      className={`occasion-scene ${compact ? "occasion-scene-compact" : ""}`}
      key={occasion}
      aria-hidden="true"
    >
      {occasion === "birthday" && (
        <svg viewBox="0 0 360 240" className="scene-svg">
          <defs>
            <radialGradient id="bdGlow" cx="50%" cy="55%" r="50%">
              <stop offset="0%" stopColor="#f4c563" stopOpacity="0.38" />
              <stop offset="100%" stopColor="#0b2522" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="180" cy="128" r="108" fill="url(#bdGlow)" />

          {/* Floating balloons */}
          <g className="anim-float-slow">
            <path d="M62 104 Q58 134 68 158" stroke="#f7e3c0" strokeWidth="1.5" fill="none" opacity="0.65" />
            <ellipse cx="62" cy="78" rx="20" ry="25" fill="#d4474b" />
            <ellipse cx="56" cy="70" rx="5" ry="9" fill="#f79a9c" opacity="0.5" />
          </g>
          <g className="anim-float-delay">
            <path d="M298 94 Q304 128 292 154" stroke="#f7e3c0" strokeWidth="1.5" fill="none" opacity="0.65" />
            <ellipse cx="298" cy="68" rx="19" ry="24" fill="#f4c563" />
            <ellipse cx="292" cy="60" rx="5" ry="8" fill="#fff3c9" opacity="0.55" />
          </g>
          <g className="anim-float-mid">
            <path d="M318 132 Q314 156 306 174" stroke="#f7e3c0" strokeWidth="1.3" fill="none" opacity="0.5" />
            <ellipse cx="318" cy="112" rx="14" ry="18" fill="#46a599" />
          </g>

          {/* Confetti sparkles */}
          <circle className="anim-twinkle" cx="105" cy="54" r="3.5" fill="#f4c563" />
          <circle className="anim-twinkle-delay" cx="255" cy="48" r="4" fill="#fbd8d9" />
          <rect className="anim-twinkle" x="92" y="136" width="7" height="7" rx="2" fill="#46a599" transform="rotate(20 95 139)" />
          <rect className="anim-twinkle-delay" x="262" y="138" width="7" height="7" rx="2" fill="#f4c563" transform="rotate(-18 265 141)" />

          {/* Cake stand */}
          <ellipse cx="180" cy="204" rx="84" ry="12" fill="#f2dec0" />
          <rect x="168" y="190" width="24" height="14" rx="4" fill="#dfc49c" />

          {/* Bottom cake tier */}
          <rect x="108" y="140" width="144" height="52" rx="14" fill="#f9d29d" />
          <path d="M108 152 Q126 166 144 152 Q162 166 180 152 Q198 166 216 152 Q234 166 252 152 L252 140 Q252 136 240 136 L120 136 Q108 136 108 140 Z" fill="#fff8ee" />

          {/* Top cake tier */}
          <rect x="132" y="96" width="96" height="44" rx="12" fill="#d4474b" />
          <path d="M132 108 Q148 122 164 108 Q180 122 196 108 Q212 122 228 108 L228 96 Q228 92 218 92 L142 92 Q132 92 132 96 Z" fill="#ffefd6" />

          {/* Candles + flickering flames */}
          {[154, 180, 206].map((cx, i) => (
            <g key={cx}>
              <rect x={cx - 4} y="68" width="8" height="26" rx="3" fill={i === 1 ? "#f4c563" : "#46a599"} />
              <path
                className={i === 1 ? "anim-flame-delay" : "anim-flame"}
                d={`M${cx} 44 Q${cx + 8} 56 ${cx} 66 Q${cx - 8} 56 ${cx} 44 Z`}
                fill="#ffcf5c"
              />
              <path
                className={i === 1 ? "anim-flame-delay" : "anim-flame"}
                d={`M${cx} 51 Q${cx + 4} 58 ${cx} 65 Q${cx - 4} 58 ${cx} 51 Z`}
                fill="#fff6d6"
              />
            </g>
          ))}
        </svg>
      )}

      {occasion === "farewell" && (
        <svg viewBox="0 0 360 240" className="scene-svg">
          <defs>
            <radialGradient id="fwGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#6bc4b8" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#0b2522" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="180" cy="120" r="110" fill="url(#fwGlow)" />

          {/* Night stars */}
          <circle className="anim-twinkle" cx="62" cy="54" r="3" fill="#f4c563" />
          <circle className="anim-twinkle-delay" cx="122" cy="36" r="2.5" fill="#fff8ee" />
          <circle className="anim-twinkle" cx="290" cy="48" r="3.5" fill="#f4c563" />
          <circle className="anim-twinkle-delay" cx="315" cy="95" r="2.5" fill="#fff8ee" />

          {/* Dotted flight trail */}
          <path
            className="anim-flight-path"
            d="M46 176 Q142 150 184 102 T304 68"
            fill="none"
            stroke="#f4c563"
            strokeWidth="2.5"
            strokeDasharray="6 7"
            strokeLinecap="round"
            opacity="0.82"
          />

          {/* Soaring paper airplane */}
          <g className="anim-plane-soar">
            <polygon points="240,74 306,56 266,104 260,84" fill="#fff8ee" />
            <polygon points="240,74 306,56 260,84" fill="#d9ebf4" />
            <polygon points="260,84 266,104 274,90" fill="#b4d2e0" />
          </g>

          {/* Graduation cap charm */}
          <g className="anim-float-slow">
            <polygon points="88,128 134,110 180,128 134,146" fill="#234843" stroke="#f4c563" strokeWidth="1.5" />
            <path d="M108 136 L108 156 Q134 166 160 156 L160 136" fill="#183632" />
            <line x1="168" y1="132" x2="168" y2="160" stroke="#f4c563" strokeWidth="2" />
            <circle cx="168" cy="162" r="3.5" fill="#f4c563" />
          </g>

          {/* Polaroid postcard */}
          <g transform="translate(206 130) rotate(5)">
            <g className="anim-float-delay">
              <rect width="74" height="66" rx="8" fill="#fffdfa" stroke="#e2cfb4" strokeWidth="1.5" />
              <rect x="7" y="7" width="60" height="40" rx="5" fill="#d5e8f2" />
              <circle cx="23" cy="22" r="6" fill="#f4c563" />
              <path d="M7 47 L28 28 L44 40 L56 30 L67 47 Z" fill="#3a867c" />
            </g>
          </g>
        </svg>
      )}

      {occasion === "anniversary" && (
        <svg viewBox="0 0 360 240" className="scene-svg">
          <defs>
            <radialGradient id="anGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#d4474b" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#0b2522" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="180" cy="124" r="108" fill="url(#anGlow)" />

          {/* Hanging warm string lights */}
          <path d="M26 52 Q180 96 334 52" fill="none" stroke="#e2cfb4" strokeWidth="1.8" opacity="0.6" />
          {[68, 124, 180, 236, 292].map((bx, idx) => (
            <g key={bx} className={idx % 2 === 0 ? "anim-twinkle" : "anim-twinkle-delay"}>
              <circle cx={bx} cy={idx === 2 ? 74 : idx === 1 || idx === 3 ? 69 : 61} r="7" fill="#f4c563" />
              <circle cx={bx} cy={idx === 2 ? 74 : idx === 1 || idx === 3 ? 69 : 61} r="13" fill="#f4c563" opacity="0.24" />
            </g>
          ))}

          {/* Rising floating hearts */}
          <path
            className="anim-heart-rise"
            d="M180 124 C180 116 168 110 162 118 C156 126 168 138 180 148 C192 138 204 126 198 118 C192 110 180 116 180 124 Z"
            fill="#d4474b"
          />
          <path
            className="anim-heart-rise-delay"
            d="M146 102 C146 97 139 94 135 99 C131 104 139 111 146 117 C153 111 161 104 157 99 C153 94 146 97 146 102 Z"
            fill="#f4c563"
          />
          <path
            className="anim-heart-rise-delay"
            d="M214 98 C214 93 207 90 203 95 C199 100 207 107 214 113 C221 107 229 100 225 95 C221 90 214 93 214 98 Z"
            fill="#fbd8d9"
          />

          {/* Clinking warm mugs */}
          <g className="anim-clink-left">
            <rect x="108" y="146" width="52" height="54" rx="12" fill="#fff8ee" />
            <path d="M108 160 Q92 160 92 174 Q92 188 108 188" fill="none" stroke="#fff8ee" strokeWidth="6" strokeLinecap="round" />
            <rect x="116" y="160" width="36" height="10" rx="5" fill="#d4474b" opacity="0.85" />
          </g>
          <g className="anim-clink-right">
            <rect x="200" y="146" width="52" height="54" rx="12" fill="#ffefd6" />
            <path d="M252 160 Q268 160 268 174 Q268 188 252 188" fill="none" stroke="#ffefd6" strokeWidth="6" strokeLinecap="round" />
            <rect x="208" y="160" width="36" height="10" rx="5" fill="#0f766e" opacity="0.85" />
          </g>
        </svg>
      )}

      {occasion === "family" && (
        <svg viewBox="0 0 360 240" className="scene-svg">
          <defs>
            <radialGradient id="famGlow" cx="50%" cy="48%" r="50%">
              <stop offset="0%" stopColor="#f4c563" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#0b2522" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="180" cy="116" r="106" fill="url(#famGlow)" />

          {/* Family keepsake tree trunk & lush canopy */}
          <ellipse cx="180" cy="210" rx="84" ry="12" fill="#17453d" />
          <path d="M168 206 L172 134 L188 134 L192 206 Z" fill="#8c5a32" />
          <circle cx="180" cy="86" r="46" fill="#226f55" />
          <circle cx="136" cy="118" r="38" fill="#1c5d47" />
          <circle cx="224" cy="118" r="38" fill="#1c5d47" />
          <circle cx="180" cy="126" r="46" fill="#2a8163" />

          {/* Glowing star topper */}
          <polygon
            className="anim-twinkle"
            points="180,22 186,34 199,36 189,45 192,58 180,52 168,58 171,45 161,36 174,34"
            fill="#f4c563"
          />

          {/* Hanging photo-frame ornaments swaying on branches */}
          <g className="anim-sway">
            <line x1="132" y1="108" x2="132" y2="122" stroke="#f4c563" strokeWidth="1.5" />
            <rect x="114" y="122" width="36" height="32" rx="6" fill="#fff8ee" />
            <rect x="119" y="127" width="26" height="17" rx="3" fill="#d4474b" />
          </g>
          <g className="anim-sway-delay">
            <line x1="226" y1="102" x2="226" y2="116" stroke="#f4c563" strokeWidth="1.5" />
            <rect x="208" y="116" width="36" height="32" rx="6" fill="#fff8ee" />
            <rect x="213" y="121" width="26" height="17" rx="3" fill="#f4c563" />
          </g>
          <g className="anim-sway">
            <line x1="180" y1="84" x2="180" y2="96" stroke="#f4c563" strokeWidth="1.5" />
            <circle cx="180" cy="108" r="13" fill="#ffefd6" />
            <path d="M180 104 C180 100 174 98 172 102 C170 105 175 110 180 114 C185 110 190 105 188 102 C186 98 180 100 180 104 Z" fill="#d4474b" />
          </g>
        </svg>
      )}

      {occasion === "friendship" && (
        <svg viewBox="0 0 360 240" className="scene-svg">
          <defs>
            <radialGradient id="frGlow" cx="50%" cy="66%" r="48%">
              <stop offset="0%" stopColor="#f4c563" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#0b2522" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="180" cy="150" r="102" fill="url(#frGlow)" />

          {/* Twine garland with swaying polaroid snapshots */}
          <path d="M32 50 Q180 86 328 50" fill="none" stroke="#e2cfb4" strokeWidth="2" />
          <g transform="translate(82 62)">
            <g className="anim-sway">
              <rect width="46" height="44" rx="6" fill="#fff8ee" />
              <rect x="5" y="5" width="36" height="26" rx="3" fill="#d5e8f2" />
            </g>
          </g>
          <g transform="translate(157 68)">
            <g className="anim-sway-delay">
              <rect width="46" height="44" rx="6" fill="#fff8ee" />
              <rect x="5" y="5" width="36" height="26" rx="3" fill="#f9e3b4" />
            </g>
          </g>
          <g transform="translate(232 62)">
            <g className="anim-sway">
              <rect width="46" height="44" rx="6" fill="#fff8ee" />
              <rect x="5" y="5" width="36" height="26" rx="3" fill="#f5d8d3" />
            </g>
          </g>

          {/* Orbiting fireflies */}
          <circle className="anim-twinkle" cx="84" cy="148" r="3.5" fill="#f4c563" />
          <circle className="anim-twinkle-delay" cx="276" cy="142" r="4" fill="#f4c563" />
          <circle className="anim-twinkle" cx="124" cy="128" r="2.5" fill="#fff8ee" />
          <circle className="anim-twinkle-delay" cx="240" cy="122" r="3" fill="#fff8ee" />

          {/* Cozy campfire logs & dancing flame */}
          <rect x="142" y="192" width="76" height="14" rx="7" fill="#7b4b20" transform="rotate(-8 180 199)" />
          <rect x="142" y="192" width="76" height="14" rx="7" fill="#9a612d" transform="rotate(8 180 199)" />
          <path
            className="anim-flame"
            d="M180 128 Q210 162 198 192 Q180 202 162 192 Q150 162 180 128 Z"
            fill="#d4474b"
          />
          <path
            className="anim-flame-delay"
            d="M180 144 Q198 168 190 190 Q180 196 170 190 Q162 168 180 144 Z"
            fill="#f4c563"
          />
          <path
            className="anim-flame"
            d="M180 160 Q189 175 185 188 Q180 192 175 188 Q171 175 180 160 Z"
            fill="#fff8d6"
          />
        </svg>
      )}

      {occasion === "christmas" && (
        <svg viewBox="0 0 360 240" className="scene-svg">
          <defs>
            <radialGradient id="xmasGlow" cx="50%" cy="46%" r="52%">
              <stop offset="0%" stopColor="#f4c563" stopOpacity="0.36" />
              <stop offset="100%" stopColor="#0b2522" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="180" cy="116" r="108" fill="url(#xmasGlow)" />

          {/* Falling snow */}
          {[
            [68, 42, "anim-snow"],
            [118, 28, "anim-snow-delay"],
            [244, 34, "anim-snow"],
            [292, 56, "anim-snow-delay"],
            [86, 118, "anim-snow-delay"],
            [274, 122, "anim-snow"],
          ].map(([sx, sy, cls], idx) => (
            <circle key={idx} cx={sx as number} cy={sy as number} r="3" fill="#fff8ee" className={cls as string} />
          ))}

          {/* Ground shadow & trunk */}
          <ellipse cx="180" cy="212" rx="88" ry="12" fill="#17453d" />
          <rect x="169" y="182" width="22" height="28" rx="4" fill="#8c5a32" />

          {/* Layered pine tree tiers */}
          <polygon points="180,38 134,98 226,98" fill="#1f6f55" />
          <polygon points="180,72 118,140 242,140" fill="#1b624b" />
          <polygon points="180,108 102,186 258,186" fill="#247b5f" />

          {/* Glowing star topper */}
          <polygon
            className="anim-twinkle"
            points="180,16 185,28 198,29 188,38 191,50 180,43 169,50 172,38 162,29 175,28"
            fill="#f4c563"
          />

          {/* Garland & twinkling bulbs */}
          <path d="M148 88 Q180 104 212 88" fill="none" stroke="#f4c563" strokeWidth="2" opacity="0.7" />
          <path d="M130 130 Q180 150 230 130" fill="none" stroke="#f4c563" strokeWidth="2" opacity="0.7" />
          <circle className="anim-twinkle" cx="160" cy="94" r="4.5" fill="#d4474b" />
          <circle className="anim-twinkle-delay" cx="198" cy="94" r="4.5" fill="#fff8ee" />
          <circle className="anim-twinkle-delay" cx="150" cy="138" r="5" fill="#f4c563" />
          <circle className="anim-twinkle" cx="180" cy="142" r="5" fill="#d4474b" />
          <circle className="anim-twinkle-delay" cx="210" cy="138" r="5" fill="#46a599" />

          {/* Swaying ornaments */}
          <g className="anim-sway">
            <circle cx="136" cy="166" r="8" fill="#d4474b" />
            <circle cx="133" cy="163" r="2.2" fill="#fff8ee" opacity="0.7" />
          </g>
          <g className="anim-sway-delay">
            <circle cx="222" cy="164" r="8" fill="#f4c563" />
            <circle cx="219" cy="161" r="2.2" fill="#fff8ee" opacity="0.7" />
          </g>

          {/* Gift boxes under the tree */}
          <rect x="116" y="188" width="32" height="24" rx="5" fill="#d4474b" />
          <rect x="129" y="188" width="6" height="24" fill="#f4c563" />
          <rect x="212" y="192" width="30" height="20" rx="5" fill="#f4c563" />
          <rect x="224" y="192" width="6" height="20" fill="#0f766e" />
        </svg>
      )}

      {occasion === "new_year" && (
        <svg viewBox="0 0 360 240" className="scene-svg">
          <defs>
            <radialGradient id="nyGlow" cx="50%" cy="46%" r="52%">
              <stop offset="0%" stopColor="#f4c563" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#0b2522" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="180" cy="116" r="108" fill="url(#nyGlow)" />

          {/* Left starburst firework */}
          <g className="anim-firework">
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <line
                key={deg}
                x1="104"
                y1="72"
                x2="104"
                y2="42"
                stroke={deg % 90 === 0 ? "#f4c563" : "#fbd8d9"}
                strokeWidth="2.5"
                strokeLinecap="round"
                transform={`rotate(${deg} 104 72)`}
              />
            ))}
            <circle cx="104" cy="72" r="5" fill="#fff8ee" />
          </g>

          {/* Right starburst firework */}
          <g className="anim-firework-delay">
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <line
                key={deg}
                x1="256"
                y1="66"
                x2="256"
                y2="38"
                stroke={deg % 90 === 0 ? "#46a599" : "#f4c563"}
                strokeWidth="2.5"
                strokeLinecap="round"
                transform={`rotate(${deg} 256 66)`}
              />
            ))}
            <circle cx="256" cy="66" r="5" fill="#fff8ee" />
          </g>

          {/* Twinkling confetti sparkles */}
          <circle className="anim-twinkle" cx="180" cy="46" r="4" fill="#f4c563" />
          <circle className="anim-twinkle-delay" cx="62" cy="128" r="3" fill="#46a599" />
          <circle className="anim-twinkle" cx="298" cy="130" r="3.5" fill="#d4474b" />

          {/* Clinking celebration flutes */}
          <g className="anim-clink-left">
            <path d="M138 112 L162 112 L156 154 Q150 162 144 154 Z" fill="#ffefd6" />
            <path d="M141 124 L159 124 L156 152 Q150 158 144 152 Z" fill="#f4c563" opacity="0.85" />
            <line x1="150" y1="158" x2="150" y2="196" stroke="#fff8ee" strokeWidth="3" />
            <ellipse cx="150" cy="198" rx="14" ry="4" fill="#fff8ee" />
          </g>
          <g className="anim-clink-right">
            <path d="M198 112 L222 112 L216 154 Q210 162 204 154 Z" fill="#ffefd6" />
            <path d="M201 124 L219 124 L216 152 Q210 158 204 152 Z" fill="#d4474b" opacity="0.78" />
            <line x1="210" y1="158" x2="210" y2="196" stroke="#fff8ee" strokeWidth="3" />
            <ellipse cx="210" cy="198" rx="14" ry="4" fill="#fff8ee" />
          </g>
        </svg>
      )}

      {occasion === "custom" && (
        <svg viewBox="0 0 360 240" className="scene-svg">
          <defs>
            <radialGradient id="custGlow" cx="50%" cy="50%" r="52%">
              <stop offset="0%" stopColor="#f4c563" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#0b2522" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="180" cy="120" r="108" fill="url(#custGlow)" />

          {/* Rising snapshots, heart & sparkles floating out of the keepsake box */}
          <g transform="translate(104 42) rotate(-10)">
            <g className="anim-float-slow">
              <rect width="54" height="48" rx="7" fill="#fff8ee" />
              <rect x="6" y="6" width="42" height="28" rx="4" fill="#d5e8f2" />
            </g>
          </g>
          <g transform="translate(204 44) rotate(11)">
            <g className="anim-float-delay">
              <rect width="54" height="48" rx="7" fill="#fff8ee" />
              <rect x="6" y="6" width="42" height="28" rx="4" fill="#f9e3b4" />
            </g>
          </g>
          <path
            className="anim-heart-rise"
            d="M180 68 C180 60 168 54 162 62 C156 70 168 82 180 92 C192 82 204 70 198 62 C192 54 180 60 180 68 Z"
            fill="#d4474b"
          />

          <circle className="anim-twinkle" cx="84" cy="96" r="3.5" fill="#f4c563" />
          <circle className="anim-twinkle-delay" cx="276" cy="96" r="3.5" fill="#46a599" />
          <circle className="anim-twinkle" cx="180" cy="30" r="4" fill="#f4c563" />

          {/* Open Keepsake Gift Box */}
          <g className="anim-gift-bounce">
            <rect x="122" y="132" width="116" height="72" rx="12" fill="#d4474b" />
            <rect x="172" y="132" width="16" height="72" fill="#f4c563" />
            <rect x="112" y="114" width="136" height="22" rx="8" fill="#be383c" />
            <rect x="172" y="114" width="16" height="22" fill="#f4c563" />
            {/* Ribbon bow */}
            <ellipse cx="164" cy="108" rx="14" ry="8" fill="#f4c563" transform="rotate(-18 164 108)" />
            <ellipse cx="196" cy="108" rx="14" ry="8" fill="#f4c563" transform="rotate(18 196 108)" />
            <circle cx="180" cy="112" r="7" fill="#ffe9b3" />
          </g>
        </svg>
      )}
    </div>
  );
}
