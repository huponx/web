import { ChevronDown, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./ui/button";

export interface CollapsibleGroupProps {
  /** The header: what the group is and how much is in it. */
  title: ReactNode;
  open: boolean;
  onToggle: () => void;
  /** Id for the tests: the group has it, its header button `<id>-toggle`. */
  testId?: string;
  /** What is inside while the group is open (a list, a Load more, a button...). Not rendered while it is closed. */
  children?: ReactNode;
}

/**
 * A group of items that is kept out of the way (the used goals, the archived ones): a header that opens and closes it and,
 * while it is open, what the page puts inside. Every such group looks the same, so one is not a child of another.
 */
export function CollapsibleGroup({ title, open, onToggle, testId, children }: CollapsibleGroupProps) {
  return (
    <section className="flex flex-col gap-2" data-testid={testId}>
      <Button variant="ghost" size="sm" className="self-start px-0 text-muted-foreground hover:bg-transparent" aria-expanded={open} onClick={onToggle} data-testid={testId ? `${testId}-toggle` : undefined}>
        {open ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
        {title}
      </Button>
      {open ? children : null}
    </section>
  );
}
