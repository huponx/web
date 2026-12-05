import { createContext, useContext } from "react";
import type { ReactNode } from "react";

/** The texts the shared components of the kit show on their own (the app passes its translations once, at the root). */
export interface UiMessages {
  loading: string;
  somethingWrong: string;
  required: string;
  invalidEmail: string;
  invalidFormat: string;
  clearField: (label: string) => string;
  empty: string;
  close: string;
  loadMore: string;
  none: string;
  /** The state next to a switch that saves at once. */
  saving: string;
  saved: string;
  /** The text of an error of the gateway in the language of the app (see `translateApiError`); undefined: use its message. */
  apiError?: (e: unknown) => string | undefined;
  /** The date and time pickers. */
  pickers: PickerMessages;
}

export interface PickerMessages {
  select: string;
  selectDate: string;
  selectMonth: string;
  thisMonth: string;
  selectTime: string;
  selectDateTime: string;
  today: string;
  tomorrow: string;
  now: string;
  clear: string;
  apply: string;
  cancel: string;
  done: string;
  previousMonth: string;
  nextMonth: string;
  /** The title of the calendar is a button: it opens the choice of the month (and of the year from there). */
  chooseMonth: string;
  chooseYear: string;
  previousYear: string;
  nextYear: string;
  previousYears: string;
  nextYears: string;
  hour: string;
  minute: string;
  date: string;
  time: string;
}

export const defaultMessages: UiMessages = {
  loading: "Loading…",
  somethingWrong: "Something went wrong.",
  required: "This field is required.",
  invalidEmail: "Enter a valid email address.",
  invalidFormat: "The format is not valid.",
  clearField: (label) => `Clear ${label}`,
  empty: "Nothing to show.",
  close: "Close",
  loadMore: "Load more",
  none: "None",
  saving: "Saving…",
  saved: "Saved",
  pickers: {
    select: "Select",
    selectDate: "Select date",
    selectMonth: "Select month",
    thisMonth: "This month",
    selectTime: "Select time",
    selectDateTime: "Date and time",
    today: "Today",
    tomorrow: "Tomorrow",
    now: "Now",
    clear: "Clear",
    apply: "Apply",
    cancel: "Cancel",
    done: "Done",
    previousMonth: "Previous month",
    nextMonth: "Next month",
    chooseMonth: "Choose month and year",
    chooseYear: "Choose year",
    previousYear: "Previous year",
    nextYear: "Next year",
    previousYears: "Previous years",
    nextYears: "Next years",
    hour: "Hour",
    minute: "Minute",
    date: "Date",
    time: "Time",
  },
};

/** The texts of the pickers the kit knows by language: a picker uses them for its `locale`, so a page needs no translation of its own. */
const pickerTexts: Record<string, PickerMessages> = {
  en: defaultMessages.pickers,
  vi: {
    select: "Chọn",
    selectDate: "Chọn ngày",
    selectMonth: "Chọn tháng",
    thisMonth: "Tháng này",
    selectTime: "Chọn giờ",
    selectDateTime: "Ngày và giờ",
    today: "Hôm nay",
    tomorrow: "Ngày mai",
    now: "Bây giờ",
    clear: "Xóa",
    apply: "Áp dụng",
    cancel: "Hủy",
    done: "Xong",
    previousMonth: "Tháng trước",
    nextMonth: "Tháng sau",
    chooseMonth: "Chọn tháng và năm",
    chooseYear: "Chọn năm",
    previousYear: "Năm trước",
    nextYear: "Năm sau",
    previousYears: "Các năm trước",
    nextYears: "Các năm sau",
    hour: "Giờ",
    minute: "Phút",
    date: "Ngày",
    time: "Giờ",
  },
};

type Context = UiMessages & { givenPickers?: Partial<PickerMessages> };

const MessagesContext = createContext<Context>(defaultMessages);

/** Gives the shared components their texts in the language of the app; without it they are in English. */
export function UiMessagesProvider({ value, children }: { value: Partial<UiMessages>; children: ReactNode }) {
  return <MessagesContext.Provider value={{ ...defaultMessages, ...value, pickers: { ...defaultMessages.pickers, ...value.pickers }, givenPickers: value.pickers }}>{children}</MessagesContext.Provider>;
}

export function useUiMessages(): UiMessages {
  return useContext(MessagesContext);
}

/**
 * The texts of the pickers for a language (the `locale` of the picker; the language of the browser without one): what the app
 * gave to `UiMessagesProvider`, else the kit's own translation of the language, else English.
 */
export function usePickerMessages(locale?: string): PickerMessages {
  const { givenPickers } = useContext(MessagesContext);
  const lang = (locale || (typeof navigator === "undefined" ? "" : navigator.language) || "en").toLowerCase().split("-")[0]!;
  return { ...(pickerTexts[lang] ?? defaultMessages.pickers), ...givenPickers };
}
