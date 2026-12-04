/** Muñeco del ahorcadito: 6 partes (cabeza, cuerpo, brazos, piernas). */
export function Hangman({ wrong, className = "" }: { wrong: number; className?: string }) {
  const stroke = "#263e1a";
  const part = (i: number) => ({ opacity: wrong > i ? 1 : 0.08, transition: "opacity 300ms" });
  return (
    <svg viewBox="0 0 200 240" className={className} role="img" aria-label={`${wrong} de 6 fallos`}>
      <g stroke="#8A4B22" strokeWidth="10" strokeLinecap="round" fill="none">
        <path d="M20 228 H120" />
        <path d="M50 228 V16 H140 V44" />
      </g>
      <g stroke={stroke} strokeWidth="9" strokeLinecap="round" fill="none">
        <circle cx="140" cy="70" r="24" style={part(0)} />
        <path d="M140 94 V160" style={part(1)} />
        <path d="M140 110 L112 140" style={part(2)} />
        <path d="M140 110 L168 140" style={part(3)} />
        <path d="M140 160 L116 204" style={part(4)} />
        <path d="M140 160 L164 204" style={part(5)} />
      </g>
    </svg>
  );
}
