"use client";

import { useMemo } from "react";
import "@/app/heroui-components.css";
import { Calendar, DateField, DatePicker, I18nProvider } from "@heroui/react";
import { parseDate } from "@internationalized/date";
import { useLocale, useTranslations } from "next-intl";
import { MdCalendarToday, MdExpandMore } from "react-icons/md";
import type { Locale } from "@/i18n/config";

/**
 * The day comes before the month and the week starts on Sunday, as in Bangladesh. Browsers do not know `en-BD`: they
 * fall back to the American order, so English dates are typed the way India writes them, which is the same.
 */
const TAG: Record<Locale, string> = { en: "en-IN", bn: "bn-BD" };
const PARTS = ["day", "month", "year"];
const NAV = "w-9 h-9 flex items-center justify-center rounded-xl hover:bg-primary/5 text-primary/70 transition-colors border border-primary/5";

/** Nothing for a date the calendar cannot show. An old task can have one: the year 12222 was accepted once. */
function toDate(value: string | undefined) {
  try {
    return value ? parseDate(value) : null;
  } catch {
    return null;
  }
}

interface Props {
  /** Read out for the field and its calendar; the visible label is up to the page. */
  label: string;
  /** `YYYY-MM-DD`, or empty. */
  value: string | undefined;
  onChange: (value: string) => void;
  /** The first and the last day that can be chosen, `YYYY-MM-DD`. */
  min?: string;
  max?: string;
}

/** A date to type or to pick from a calendar, in the reader's language. */
export default function DateInput({ label, value, onChange, min, max }: Props) {
  const locale = useLocale() as Locale;
  const t = useTranslations("common");
  // Given to the field and to its calendar: a calendar without limits sets its own (1900 to 2099) and ignores the field's.
  const minValue = useMemo(() => toDate(min) ?? undefined, [min]);
  const maxValue = useMemo(() => toDate(max) ?? undefined, [max]);
  return (
    <I18nProvider locale={TAG[locale]}>
      <DatePicker
        aria-label={label}
        className="w-full"
        value={toDate(value)}
        minValue={minValue}
        maxValue={maxValue}
        onChange={(date) => date && onChange(date.toString())}
      >
        <DateField.Group className="h-11 border border-primary/20 bg-background rounded-lg flex items-center gap-2 focus-within:ring-2 focus-within:ring-secondary transition-all">
          <DateField.Input className="flex-1 text-sm text-primary">
            {(segment) => (
              <DateField.Segment segment={segment} className="focus:bg-secondary/20 focus:text-secondary rounded px-0.5 outline-none">
                {/* While a part is empty it names itself. The library writes "dd" and "yyyy" in Bangla too. */}
                {segment.isPlaceholder && PARTS.includes(segment.type) ? t(`datePart.${segment.type}`) : segment.text}
              </DateField.Segment>
            )}
          </DateField.Input>
          <DateField.Suffix>
            <DatePicker.Trigger aria-label={t("openCalendar")} className="p-1.5 -mr-1 rounded-md hover:bg-primary/5 text-primary/70 transition-colors">
              <MdCalendarToday className="text-lg" />
            </DatePicker.Trigger>
          </DateField.Suffix>
        </DateField.Group>
        <DatePicker.Popover className="bg-white border border-primary/10 shadow-2xl rounded-2xl p-6 min-w-[290px] md:min-w-[320px]">
          <Calendar aria-label={label} className="w-full" minValue={minValue} maxValue={maxValue}>
            <Calendar.Header className="flex items-center justify-between gap-2 mb-2">
              <Calendar.YearPickerTrigger className="flex-1 flex justify-start text-base font-extrabold text-primary px-3 py-2 rounded-xl hover:bg-primary/5 transition-colors group">
                <Calendar.YearPickerTriggerHeading />
                <MdExpandMore className="ml-1 text-primary/30 group-hover:text-primary transition-colors" />
              </Calendar.YearPickerTrigger>
              <div className="flex gap-1.5 shrink-0">
                <Calendar.NavButton slot="previous" aria-label={t("previousMonth")} className={NAV} />
                <Calendar.NavButton slot="next" aria-label={t("nextMonth")} className={NAV} />
              </div>
            </Calendar.Header>
            {/* The short Bangla name of Thursday does not fit above its column. */}
            <Calendar.Grid weekdayStyle={locale === "bn" ? "narrow" : "short"} className="w-full border-separate border-spacing-y-1">
              <Calendar.GridHeader>
                {(day) => <Calendar.HeaderCell className="text-[11px] font-black text-primary/70 uppercase tracking-widest pb-4">{day}</Calendar.HeaderCell>}
              </Calendar.GridHeader>
              <Calendar.GridBody>
                {(date) => (
                  <Calendar.Cell
                    date={date}
                    className="w-9 h-9 text-sm rounded-xl font-bold transition-all data-[selected=true]:bg-primary data-[selected=true]:text-white data-[outside-month=true]:opacity-20 hover:bg-secondary/10 hover:text-secondary cursor-pointer flex items-center justify-center data-[disabled=true]:opacity-10 data-[disabled=true]:cursor-not-allowed data-[today=true]:border data-[today=true]:border-secondary/30"
                  />
                )}
              </Calendar.GridBody>
            </Calendar.Grid>
            <Calendar.YearPickerGrid className="w-full">
              <Calendar.YearPickerGridBody>
                {({ year }) => (
                  <Calendar.YearPickerCell
                    year={year}
                    className="p-2 text-sm font-semibold rounded-lg hover:bg-primary/5 text-primary data-[selected=true]:bg-primary data-[selected=true]:text-white transition-colors"
                  />
                )}
              </Calendar.YearPickerGridBody>
            </Calendar.YearPickerGrid>
          </Calendar>
        </DatePicker.Popover>
      </DatePicker>
    </I18nProvider>
  );
}
