const PETALS = [0, 45, 90, 135, 180, 225, 270, 315];

export function LogoMark({ className = 'size-7' }: { className?: string }) {
  // A gold wax seal stamped with a rising arrow: sales that grow, kept sealed.
  return (
    <svg viewBox="0 0 34 34" className={className} aria-hidden>
      <g fill="#F0B90B">
        <circle cx="17" cy="17" r="13" />
        {PETALS.map((a) => (
          <circle key={a} cx={17 + 13.5 * Math.cos((a * Math.PI) / 180)} cy={17 + 13.5 * Math.sin((a * Math.PI) / 180)} r="3.3" />
        ))}
      </g>
      <circle cx="17" cy="17" r="10" fill="none" stroke="#17150F" strokeOpacity=".22" strokeWidth="1" />
      <path d="M10.5 21 L17 13.5 L23.5 21" fill="none" stroke="#17150F" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark className="size-8" />
      <span className="font-display text-2xl leading-none tracking-tight">Accrue</span>
    </span>
  );
}
