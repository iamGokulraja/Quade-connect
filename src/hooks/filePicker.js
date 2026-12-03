import { useEffect, useRef, useState } from "react";
import toast from "../lib/toast";

// Shared by "create post" and "add moment": pick files, check each one, keep a preview, remove, clean up.
// validate(file) returns an error text or null. extra(file) adds fields to each item (e.g. a media type).
export function useFilePicker({ validate, max, noun = "files", extra }) {
  const [items, setItems] = useState([]); // [{ file, url, ...extra }]
  const live = useRef([]);
  live.current = items;
  useEffect(() => () => live.current.forEach((i) => URL.revokeObjectURL(i.url)), []);

  const add = (list) => {
    const ok = [];
    for (const file of Array.from(list || [])) {
      const problem = validate?.(file);
      if (problem) { toast.error(problem); continue; }
      ok.push({ file, url: URL.createObjectURL(file), ...(extra ? extra(file) : {}) });
    }
    const room = Math.max(max - live.current.length, 0);
    if (ok.length > room) { toast.error(`You can add up to ${max} ${noun}.`); ok.slice(room).forEach((o) => URL.revokeObjectURL(o.url)); }
    setItems((cur) => [...cur, ...ok.slice(0, room)]);
  };
  const drop = (i) => setItems((cur) => { URL.revokeObjectURL(cur[i].url); return cur.filter((_, k) => k !== i); });
  const clear = () => setItems((cur) => { cur.forEach((i) => URL.revokeObjectURL(i.url)); return []; });
  return { items, add, drop, clear, full: items.length >= max };
}
