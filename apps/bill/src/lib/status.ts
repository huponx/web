import type { EventTone } from "@huponx/ui-kit";
import type { BillStatus, OperationStatus } from "../billApi";

/** The colour of a status on the calendar: overdue red, due soon orange, paid green, skipped and cancelled grey. */
export function toneOf(status: BillStatus): EventTone {
  switch (status) {
    case "overdue":
      return "danger";
    case "due_today":
    case "upcoming":
    case "partially_paid":
      return "warning";
    case "settled":
      return "success";
    default:
      return "neutral";
  }
}

export type BadgeTone = "default" | "secondary" | "outline" | "destructive" | "success" | "warning";

export function badgeOf(status: BillStatus): BadgeTone {
  switch (status) {
    case "overdue":
      return "destructive";
    case "due_today":
    case "partially_paid":
      return "warning";
    case "settled":
      return "success";
    case "upcoming":
      return "outline";
    default:
      return "secondary";
  }
}

/** An operation that needs a decision or a retry. */
export const operationNeedsAttention = (s: OperationStatus): boolean => s === "RECONCILIATION_REQUIRED" || s === "FAILED";
