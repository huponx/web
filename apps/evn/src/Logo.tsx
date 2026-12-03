import { useId } from "react";

/** Logo of the evn app: a bolt on the primary color of the theme, so it works in light and dark. The same drawing is `public/logo.svg` (favicon). */
export function EvnLogo({ className = "size-8", title }: { className?: string; title?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 32 32" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-labelledby={title ? id : undefined} xmlns="http://www.w3.org/2000/svg">
      {title ? <title id={id}>{title}</title> : null}
      <rect x="2" y="2" width="28" height="28" rx="7" fill="var(--primary)" />
      <path d="M18 5 9 18h6l-1 9 9-13h-6l1-9Z" fill="#f5b942" />
    </svg>
  );
}
