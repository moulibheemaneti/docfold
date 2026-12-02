/**
 * Search parameters <-> URL query strings (`?q=&tag=a&status=&author=&folder=&match=&sort=`).
 */

import type { SearchParams, SortKey } from "../types";

export const SORT_KEYS: readonly SortKey[] = ["relevance", "newest", "oldest", "title"];

// Shared by every `{ ...DEFAULT_PARAMS, … }` copy, so it must never change: frozen, lists included.
const NONE: string[] = [];
Object.freeze(NONE);

export const DEFAULT_PARAMS: SearchParams = Object.freeze({
  q: "",
  tags: NONE,
  statuses: NONE,
  authors: NONE,
  folder: "",
  match: "all",
  sort: "relevance",
});

export const unique = (values: string[]): string[] => [...new Set(values)];

const listParam = (query: URLSearchParams, key: string): string[] =>
  unique(
    query
      .getAll(key)
      .flatMap((value) => value.split(","))
      .map((value) => value.trim().toLowerCase().replace(/^#/, ""))
      .filter(Boolean),
  );

/** Case-insensitive name comparison: `?author=jane doe` finds "Jane Doe". */
export const sameName = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** Author names keep their case, and a comma is part of the name: one name per `author=`. */
const nameParam = (query: URLSearchParams, key: string): string[] => {
  const names: string[] = [];
  for (const value of query.getAll(key)) {
    const name = value.trim().replace(/\s+/g, " ");
    if (name && !names.some((other) => sameName(other, name))) names.push(name);
  }
  return names;
};

/**
 * Reads `?q=&tag=a&tag=b&status=&author=&folder=&match=any&sort=newest` (comma lists also work
 * for tags and statuses: `tag=a,b`).
 */
export const parseSearchParams = (query: URLSearchParams): SearchParams => {
  const sort = query.get("sort") as SortKey | null;
  return {
    q: (query.get("q") ?? "").trim(),
    tags: listParam(query, "tag"),
    statuses: listParam(query, "status"),
    authors: nameParam(query, "author"),
    folder: (query.get("folder") ?? "").trim().replace(/^\/+|\/+$/g, ""),
    match: query.get("match") === "any" ? "any" : "all",
    sort: sort && SORT_KEYS.includes(sort) ? sort : "relevance",
  };
};

/** Builds a query string with only the non-default values (no leading "?"). */
export const toQueryString = (params: Partial<SearchParams>): string => {
  const query = new URLSearchParams();
  if (params.q) query.set("q", params.q);
  for (const tag of params.tags ?? []) query.append("tag", tag);
  for (const status of params.statuses ?? []) query.append("status", status);
  for (const author of params.authors ?? []) query.append("author", author);
  if (params.folder) query.set("folder", params.folder);
  if (params.match && params.match !== DEFAULT_PARAMS.match) query.set("match", params.match);
  if (params.sort && params.sort !== DEFAULT_PARAMS.sort) query.set("sort", params.sort);
  return query.toString();
};

/** Adds the value if missing, removes it if present. */
export const toggle = (values: readonly string[], value: string): string[] =>
  values.includes(value) ? values.filter((v) => v !== value) : [...values, value];

/** Query parameters that belong to the documents list (see parseSearchParams). */
export const SEARCH_KEYS = ["q", "tag", "status", "author", "folder", "match", "sort"];
