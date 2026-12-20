import { useMemo, useState } from "react";
import {
  addDays,
  currentStreak,
  dateFromIso,
  daysBetweenInclusive,
  lastDays,
  parseDate,
  libraryStats,
  pagesByDate,
  pagesForBookInRange,
  targetWindow,
  todayKey,
} from "./lib/reading";
import type { Book, LibraryData, ReadingSession } from "./types";
import "./Insights.css";

type ChartPeriod = "daily" | "weekly" | "monthly";
type GoalWindow = {
  label: string;
  start: string;
  end: string;
  targetPages: number;
  pagesRead: number;
  progress: number;
};
type Item = { key: string; label: string; pages: number; axisLabel: string };
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function InsightsPage({
  library,
  onHistory,
}: {
  library: LibraryData;
  onHistory: () => void;
}) {
  const stats = libraryStats(library);
  const total = library.sessions.reduce((sum, s) => sum + s.pagesRead, 0);
  const days = Object.values(pagesByDate(library.sessions)).filter((n) => n > 0).length;
  return (
    <div className="insights">
      <header className="insights-header">
        <h1>Reading insights</h1>
        <button className="btn quiet" onClick={onHistory}>
          History
        </button>
      </header>
      <dl className="insights-stats">
        <Metric label="Pages today" value={stats.pagesToday} />
        <Metric label="Current streak" value={plural(stats.streak, "day")} />
        <Metric label="Pages logged" value={total} />
        <Metric label="Average per reading day" value={days ? Math.round(total / days) : 0} />
      </dl>
      {library.sessions.length ? (
        <>
          <Evolution sessions={library.sessions} />
          <Calendar sessions={library.sessions} />
        </>
      ) : (
        <p className="no-entries">Log your first pages to see your reading history here.</p>
      )}
    </div>
  );
}
function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="insights-metric">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function shortDate(day: string) {
  return parseDate(day).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function useSelection(length: number, horizontalStep = 1, verticalStep = 1) {
  const [selected, setIndex] = useState(length - 1);
  function keys(e: React.KeyboardEvent) {
    const moves: Record<string, number> = {
      ArrowLeft: -horizontalStep,
      ArrowRight: horizontalStep,
      ArrowUp: -verticalStep,
      ArrowDown: verticalStep,
      Home: -length,
      End: length,
    };
    if (Object.hasOwnProperty.call(moves, e.key)) {
      e.preventDefault();
      setIndex((i) => Math.max(0, Math.min(length - 1, i + moves[e.key])));
    }
  }
  return { selected, setIndex, keys };
}

function Evolution({ sessions }: { sessions: ReadingSession[] }) {
  const [period, setPeriod] = useState<ChartPeriod>("daily");
  const points = useMemo(() => readingEvolutionPoints(sessions, period), [sessions, period]);
  return (
    <section className="insights-section">
      <div className="section-heading">
        <h2>Pages read</h2>
        <div className="insights-period" role="group" aria-label="Chart period">
          {(["daily", "weekly", "monthly"] as const).map((p) => (
            <button key={p} aria-pressed={period === p} onClick={() => setPeriod(p)}>
              {p}
            </button>
          ))}
        </div>
      </div>
      {points.some((p) => p.pages) ? (
        <BarChart key={period} points={points} />
      ) : (
        <p className="no-entries">
          No pages logged from {points[0].axisLabel} to {points[points.length - 1].axisLabel}
        </p>
      )}
    </section>
  );
}

function BarChart({ points }: { points: Item[] }) {
  const { selected, setIndex, keys } = useSelection(points.length);
  const max = Math.ceil(Math.max(...points.map((p) => p.pages)) / 4) * 4;
  const item = points[selected];
  return (
    <>
      <p className="insights-readout" aria-live="polite">
        {item.label} · <strong>{plural(item.pages, "page")}</strong>
      </p>
      <div className="insights-chart">
        <div className="insights-chart-scale">
          {[4, 3, 2, 1, 0].map((n) => (
            <span key={n}>{(max * n) / 4}</span>
          ))}
        </div>
        <div className="insights-plot">
          <div className="insights-gridlines">
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
          <div
            className="insights-bars"
            tabIndex={0}
            role="group"
            aria-label="Pages read. Use arrow keys to explore."
            onKeyDown={keys}
          >
            {points.map((p, i) => (
              <div
                key={p.key}
                className={`insights-bar-column ${selected === i ? "selected" : ""}`}
                onMouseEnter={() => setIndex(i)}
                onClick={() => setIndex(i)}
              >
                <div className="insights-bar" style={{ height: `${(p.pages / max) * 100}%` }} />
              </div>
            ))}
          </div>
          <div className="insights-axis">
            {[0, Math.floor(points.length / 2), points.length - 1].map((i) => (
              <span key={i}>{points[i].axisLabel}</span>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

function shade(value: number) {
  return {
    backgroundColor: `rgb(177 218 208 / ${value ? 0.34 + 0.66 * Math.min(value, 1) : 0.12})`,
  };
}

function Calendar({ sessions }: { sessions: ReadingSession[] }) {
  const totals = pagesByDate(sessions),
    days = lastDays(90),
    max = Math.max(1, ...days.map((d) => totals[d] ?? 0));
  const { selected, setIndex, keys } = useSelection(days.length, 7);
  const offset = parseDate(days[0]).getDay();
  const column = (i: number) => Math.floor((i + offset) / 7) + 1;
  const columns = column(days.length - 1);
  return (
    <section className="insights-section activity">
      <div>
        <h2>Reading days</h2>
        <p className="insights-hint">
          {days.filter((d) => totals[d] > 0).length} of the last 90 days
        </p>
        <p className="insights-readout" aria-live="polite">
          {shortDate(days[selected])} ·{" "}
          <strong>{plural(totals[days[selected]] ?? 0, "page")}</strong>
        </p>
      </div>
      <div
        className="insights-calendar"
        tabIndex={0}
        role="group"
        style={{ gridTemplateColumns: `28px repeat(${columns},1fr)` }}
        aria-label="Reading calendar. Use arrow keys to explore dates."
        onKeyDown={keys}
      >
        {["Sun", "Tue", "Thu", "Sat"].map((day, i) => (
          <span key={day} style={{ gridColumn: 1, gridRow: i * 2 + 2 }}>
            {day}
          </span>
        ))}
        {days.map((day, i) => {
          const col = column(i);
          if (day.slice(8) !== "01" && !(i === 0 && parseDate(day).getDate() <= 15)) return null;
          if (col === columns) return null;
          return (
            <span key={day} style={{ gridRow: 1, gridColumn: `${col + 1} / span 2` }}>
              {parseDate(day).toLocaleDateString(undefined, { month: "short" })}
            </span>
          );
        })}
        {days.map((day, i) => (
          <div
            key={day}
            className={`insights-day ${selected === i ? "selected" : ""}`}
            style={{
              gridColumn: column(i) + 1,
              gridRow: ((i + offset) % 7) + 2,
              ...shade((totals[day] ?? 0) / max),
            }}
            onMouseEnter={() => setIndex(i)}
            onClick={() => setIndex(i)}
          />
        ))}
      </div>
    </section>
  );
}

function Goals({ windows }: { windows: GoalWindow[] }) {
  const columns = windows.length === 20 ? 10 : 15;
  const { selected, setIndex, keys } = useSelection(windows.length, 1, columns);
  const item = windows[selected];
  return (
    <section className="insights-section activity">
      <div>
        <h2>Reading goals</h2>
        <p className="insights-hint">
          Goal met in {windows.filter((w) => w.progress >= 1).length} of {windows.length} periods
        </p>
        <p className="insights-readout" aria-live="polite">
          {shortDate(item.start)}
          {item.end !== item.start && " – " + shortDate(item.end)} ·{" "}
          <strong>
            {item.pagesRead} of {plural(item.targetPages, "page")}
          </strong>
        </p>
      </div>
      <div
        className="insights-goals"
        style={{ gridTemplateColumns: `repeat(${columns},1fr)` }}
        tabIndex={0}
        role="group"
        aria-label="Goal history. Use arrow keys to explore."
        onKeyDown={keys}
      >
        {windows.map((w, i) => (
          <div
            key={w.start}
            className={`insights-day ${selected === i ? "selected" : ""}`}
            style={shade(w.progress)}
            onMouseEnter={() => setIndex(i)}
            onClick={() => setIndex(i)}
          />
        ))}
      </div>
    </section>
  );
}

export function BookInsights({ book, sessions }: { book: Book; sessions: ReadingSession[] }) {
  const a = bookAnalytics(book, sessions),
    target = targetWindow(book, sessions),
    bookSessions = sessions.filter((s) => s.bookId === book.id);
  return (
    <div className="insights book-insights">
      <dl className="insights-stats">
        <Metric label="Pages today" value={a.pagesToday} />
        <Metric label="Pages left" value={a.pagesRemaining} />
        <Metric label="Goals met" value={`${a.goalMeetRate}%`} />
        <Metric label="Best day" value={plural(a.bestDayPages, "page")} />
      </dl>
      {target.targetPages > 0 && (
        <div className="target-summary">
          {target.windowLabel} · {target.pagesRead} of {target.targetPages} pages
          <progress value={target.progress} max={1} aria-label="Current reading goal" />
        </div>
      )}
      <Goals key={book.target.kind} windows={a.goalWindows} />
      <dl className="insights-stats">
        <Metric label="Average session" value={plural(a.averageSessionPages, "page")} />
        <Metric label="Reading days" value={a.readingDays} />
        <Metric label="Sessions" value={a.sessionCount} />
        <Metric
          label="Estimated finish"
          value={
            /^\d{4}-/.test(a.estimatedFinish) ? shortDate(a.estimatedFinish) : a.estimatedFinish
          }
        />
      </dl>
      {a.sessionCount > 0 && (
        <>
          <Evolution sessions={bookSessions} />
          <Calendar sessions={bookSessions} />
          <p className="insights-hint">
            {plural(a.pagesRecorded, "page")} logged · {plural(a.currentBookStreak, "day")} in a row
          </p>
        </>
      )}
    </div>
  );
}
function bookAnalytics(book: Book, sessions: ReadingSession[]) {
  const bookSessions = sessions.filter((session) => session.bookId === book.id);
  const pagesRecorded = bookSessions.reduce((sum, session) => sum + session.pagesRead, 0);
  const pagesToday = pagesForBookInRange(sessions, book.id, todayKey(), todayKey());
  const totals = pagesByDate(bookSessions);
  const readingDays = Object.values(totals).filter((pages) => pages > 0).length;
  const bestDayPages = Math.max(0, ...Object.values(totals));
  const sessionCount = bookSessions.length;
  const averageSessionPages = sessionCount ? Math.round(pagesRecorded / sessionCount) : 0;
  const currentBookStreak = currentStreak(bookSessions);
  const goalWindows = goalWindowsForBook(book, sessions);
  const windowsWithTarget = goalWindows.filter((window) => window.targetPages > 0);
  const metWindows = windowsWithTarget.filter(
    (window) => window.pagesRead >= window.targetPages,
  ).length;
  const goalMeetRate = windowsWithTarget.length
    ? Math.round((metWindows / windowsWithTarget.length) * 100)
    : 0;
  const recentPace = recentAveragePages(bookSessions);
  const pagesRemaining = Math.max(0, book.totalPages - book.currentPage);
  const estimatedFinish =
    pagesRemaining === 0
      ? "Finished"
      : recentPace > 0
        ? addDays(todayKey(), Math.ceil(pagesRemaining / recentPace))
        : "No pace yet";

  return {
    averageSessionPages,
    bestDayPages,
    currentBookStreak,
    estimatedFinish,
    goalMeetRate,
    goalWindows,
    pagesRecorded,
    pagesToday,
    pagesRemaining,
    readingDays,
    sessionCount,
  };
}

function goalWindowsForBook(book: Book, sessions: ReadingSession[]): GoalWindow[] {
  const today = todayKey();
  const added = dateFromIso(book.addedAt);

  if (book.target.kind === "pagesPerWeek") {
    const currentStart = weekStart(today);
    const targetPages = book.target.pages;
    return Array.from({ length: 20 }, (_, index) => {
      const start = addDays(currentStart, (index - 19) * 7);
      const end = addDays(start, 6);
      const pagesRead = pagesForBookInRange(sessions, book.id, start, end);
      return makeGoalWindow(start, end, targetPages, pagesRead);
    });
  }

  if (book.target.kind === "pagesEveryDays") {
    const interval = Math.max(1, book.target.days);
    const targetPages = book.target.pages;
    const elapsed = Math.max(0, daysBetweenInclusive(added, today) - 1);
    const currentStart = addDays(added, Math.floor(elapsed / interval) * interval);
    return Array.from({ length: 30 }, (_, index) => {
      const start = addDays(currentStart, (index - 29) * interval);
      const end = addDays(start, interval - 1);
      const pagesRead = pagesForBookInRange(sessions, book.id, start, end);
      return makeGoalWindow(start, end, targetPages, pagesRead);
    });
  }

  const dailyTarget =
    book.target.kind === "deadline"
      ? Math.max(1, Math.ceil(book.totalPages / daysBetweenInclusive(added, book.target.finishBy)))
      : book.target.pages;

  return lastDays(60).map((day) => {
    const pagesRead = pagesForBookInRange(sessions, book.id, day, day);
    return makeGoalWindow(day, day, dailyTarget, pagesRead);
  });
}

function makeGoalWindow(
  start: string,
  end: string,
  targetPages: number,
  pagesRead: number,
): GoalWindow {
  return {
    label: start === end ? start : `${start} to ${end}`,
    start,
    end,
    targetPages,
    pagesRead,
    progress: pagesRead / Math.max(1, targetPages),
  };
}

function readingEvolutionPoints(sessions: ReadingSession[], period: ChartPeriod) {
  if (period === "daily") {
    return lastDays(30).map((day) => ({
      key: day,
      label: shortDate(day),
      axisLabel: shortDate(day),
      pages: pagesForRange(sessions, day, day),
    }));
  }

  if (period === "weekly") {
    const currentStart = weekStart(todayKey());
    return Array.from({ length: 12 }, (_, index) => {
      const start = addDays(currentStart, (index - 11) * 7);
      const end = addDays(start, 6);
      return {
        key: start,
        label: `${shortDate(start)} – ${shortDate(end)}`,
        axisLabel: shortDate(start),
        pages: pagesForRange(sessions, start, end),
      };
    });
  }

  const currentMonth = monthStart(new Date());
  return Array.from({ length: 12 }, (_, index) => {
    const start = addMonths(currentMonth, index - 11);
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
    const startKey = dateKeyFromDate(start);
    const endKey = dateKeyFromDate(end);

    return {
      key: startKey,
      label: start.toLocaleDateString(undefined, { month: "long", year: "numeric" }),
      axisLabel: start.toLocaleDateString(undefined, { month: "short" }),
      pages: pagesForRange(sessions, startKey, endKey),
    };
  });
}

function pagesForRange(sessions: ReadingSession[], start: string, end: string): number {
  return sessions
    .filter((session) => session.date >= start && session.date <= end)
    .reduce((sum, session) => sum + session.pagesRead, 0);
}

function recentAveragePages(sessions: ReadingSession[]): number {
  const totals = pagesByDate(sessions);
  const activeDays = lastDays(14)
    .map((day) => totals[day] ?? 0)
    .filter((pages) => pages > 0);
  if (!activeDays.length) {
    return 0;
  }

  return Math.round(activeDays.reduce((sum, pages) => sum + pages, 0) / activeDays.length);
}

function weekStart(day: string): string {
  const date = new Date(`${day}T00:00:00`);
  const dayIndex = date.getDay();
  const mondayOffset = dayIndex === 0 ? -6 : 1 - dayIndex;
  date.setDate(date.getDate() + mondayOffset);
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const dateDay = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${dateDay}`;
}

function monthStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addMonths(date: Date, months: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

function dateKeyFromDate(date: Date): string {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}
