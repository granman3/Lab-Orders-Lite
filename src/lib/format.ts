// Formatting helpers used at the display boundary. Cents never become floats anywhere
// in the app — they're divided by 100 only here, on the way to the screen.

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export function formatCents(cents: number): string {
  return currencyFormatter.format(cents / 100);
}

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
});

export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return dateFormatter.format(d);
}

// HTML <input type="date"> wants YYYY-MM-DD.
export function toDateInputValue(date: Date | string | null | undefined): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

// Parses a YYYY-MM-DD string as LOCAL midnight. `new Date("1989-04-12")` parses
// as UTC midnight, which then renders one day earlier in any negative-UTC
// timezone — the classic "DOB shifts by a day" bug. Always use this for date-
// only fields (dateOfBirth, etc.) where the calendar day is what we mean.
export function parseLocalDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
