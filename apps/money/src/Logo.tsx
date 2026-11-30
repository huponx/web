import { useId } from "react";

/** Logo of the money app: a wallet note with a coin. It uses the primary color of the theme. The same drawing is `public/logo.svg`. */
export function MoneyLogo({ className = "size-8", title }: { className?: string; title?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 32 32" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-labelledby={title ? id : undefined} xmlns="http://www.w3.org/2000/svg">
      {title ? <title id={id}>{title}</title> : null}
      <rect x="2" y="2" width="28" height="28" rx="7" fill="var(--primary)" />
      <rect x="7" y="10" width="18" height="12" rx="2.5" fill="var(--primary-foreground)" />
      <circle cx="16" cy="16" r="3" fill="#f5b942" />
      <rect x="9" y="12.5" width="3" height="1.6" rx=".8" fill="var(--primary)" fillOpacity=".55" />
    </svg>
  );
}
