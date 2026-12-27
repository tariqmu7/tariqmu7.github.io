// Copy of shared/google/watch-history.js in the Project dashboard repo (27 Dec 2026). Change it there first, then copy.
// ============================================================================
// watch-history.js — one tank's ⚑ watch points, ready to list.
//
// Shared by the dashboard (the panel a tank card opens) and the entry app (the
// fold in the tank's form). Plain JS, no React: each app draws the list in its
// own style.
//
// The Script's `watchHistory {tag}` (google-script/Read.js buildWatchHistory)
// answers { tag, siteName, days, entries[] }, newest first, one entry per text
// a day's row has held: { key, asOfDate, text, by, at, current, sameAsBefore }.
// `current:false` = typed and then saved over the same day. `sameAsBefore` =
// the standing note was carried forward unchanged from the day before.
//
// groupWatchHistory() folds a run of carried-forward days into one item, so a
// note that stood for nine days reads once, "12 Oct → 20 Oct · 9 days", with
// whoever first wrote it. A same-day replaced text stays inside its item,
// labelled with its date, so nothing typed is hidden.
//
// The Open/Done tick: an entry may carry `mark: { status, by, at }` (the
// watch_marks tab). An item takes the newest mark among the days it folds,
// and is ticked through its own `key` (the day the note was first written),
// which stays the same while the note is carried forward.
// ============================================================================

/**
 * Entries (newest first) → items, newest first:
 *   { key, text, by, at, firstDate, lastDate, days, mark, replaced: [{ key, asOfDate, text, by, at }] }
 * `mark` is { status: 'open'|'done', by, at } or null (never ticked = open).
 */
export function groupWatchHistory(entries = []) {
  const items = [];
  let open = null;        // the item a carried-forward day belongs to
  let foldNext = false;   // the next older standing note is this same text
  entries.forEach((e) => {
    if (!e.current) {
      const target = open || items[items.length - 1];
      if (target) target.replaced.push({ key: e.key, asOfDate: e.asOfDate, text: e.text, by: e.by, at: e.at });
      else items.push({ ...item(e), replaced: [] });   // cannot happen with the Script's order; kept honest
      return;
    }
    if (open && foldNext) {
      // An older day of the same note: the item now starts here, and this is who wrote it first.
      open.firstDate = e.asOfDate;
      open.days += 1;
      open.by = e.by;
      open.at = e.at;
      open.key = e.key;
      open.mark = newerMark(open.mark, e.mark);
    } else {
      open = item(e);
      items.push(open);
    }
    foldNext = !!e.sameAsBefore;
  });
  return items;
}

function item(e) {
  return {
    key: e.key, text: e.text, by: e.by || null, at: e.at || null,
    firstDate: e.asOfDate, lastDate: e.asOfDate, days: 1, replaced: [],
    mark: e.mark || null,
  };
}

function newerMark(a, b) {
  if (!a) return b || null;
  if (!b) return a;
  return String(b.at || '') > String(a.at || '') ? b : a;
}

/** Is this item ticked done? */
export const isDone = (it) => it?.mark?.status === 'done';

/** Items → { open, done } counts, for the line above the list. */
export function markCounts(items = []) {
  const done = items.filter(isDone).length;
  return { open: items.length - done, done };
}

/**
 * The same answer built from `tankHistory` alone, for the builds with no Script
 * (local development against the Node server, the offline review build). That
 * history keeps one row per day, so a same-day replaced text cannot be shown.
 */
export function watchFromTankHistory(history) {
  const blank = (v) => v === null || v === undefined || String(v).trim() === '';
  const entries = (history?.issues || [])
    .filter((i) => !blank(i.watchPoint))
    .map((i) => ({
      key: `${i.asOfDate}#1`, asOfDate: i.asOfDate, text: String(i.watchPoint),
      by: i.enteredBy || null, at: i.createdAt || null, current: true,
    }))
    .sort((a, b) => (a.asOfDate < b.asOfDate ? 1 : a.asOfDate > b.asOfDate ? -1 : 0));
  entries.forEach((e, i) => {
    const older = entries[i + 1];
    e.sameAsBefore = !!older && older.text.trim() === e.text.trim();
  });
  return {
    tag: history?.tag || null,
    siteName: history?.siteName || null,
    days: (history?.issues || []).length,
    entries,
  };
}
