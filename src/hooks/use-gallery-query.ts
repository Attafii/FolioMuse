"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { ConsentTier, QualityLevel } from "@/domain/curation/types";
import type { SortKey } from "@/lib/gallery-query";

/**
 * Client access to the paginated gallery API (LCP fix).
 *
 * The server executes filtering/sorting/pagination; the client only
 * serializes params and renders one page (~30 KB). A tiny module cache
 * dedupes identical concurrent requests (homepage sections often share
 * params) without keeping the corpus in memory.
 */

export interface GalleryQueryParams {
  q?: string;
  role?: string[];
  style?: string[];
  stack?: string[];
  quality?: QualityLevel[];
  consent?: ConsentTier[];
  source?: string[];
  /** Exact item ids (Liked page reads client bookmark ids). */
  ids?: string[];
  sort?: SortKey;
  page?: number;
  pageSize?: number;
}

export interface GalleryFacet {
  value: string;
  count: number;
}

/** Shape served by /api/gallery/facets (superset used by all filter UIs). */
export interface GalleryFacets {
  /** Grand total of accepted portfolios (top-level on the API payload). */
  total?: number;
  roles: GalleryFacet[];
  styles: GalleryFacet[];
  stacks: GalleryFacet[];
  qualities: GalleryFacet[];
  consents: GalleryFacet[];
}

export interface GalleryPageState {
  items: import("@/domain/curation/types").GalleryItemSummary[];
  total: number;
  page: number;
  pageSize: number;
  loading: boolean;
  error: string | null;
}

type PageState = GalleryPageState;
export type GalleryPageData = Omit<PageState, "loading" | "error">;

function serialize(params: GalleryQueryParams): string {
  const sp = new URLSearchParams();
  if (params.q?.trim()) sp.set("q", params.q.trim());
  for (const r of params.role ?? []) sp.append("role", r);
  for (const s of params.style ?? []) sp.append("style", s);
  for (const s of params.stack ?? []) sp.append("stack", s);
  for (const src of params.source ?? []) sp.append("source", src);
  for (const id of params.ids ?? []) sp.append("id", id);
  for (const q2 of params.quality ?? []) sp.append("quality", q2);
  for (const c of params.consent ?? []) sp.append("consent", c);
  if (params.sort && params.sort !== "newest") sp.set("sort", params.sort);
  if (params.page && params.page > 1) sp.set("page", String(params.page));
  if (params.pageSize) sp.set("pageSize", String(params.pageSize));
  return sp.toString();
}

const pageCache = new Map<string, PageState>();
const inFlight = new Map<string, Promise<PageState>>();
const listeners = new Map<string, Set<() => void>>();

async function fetchPage(key: string, qs: string): Promise<PageState> {
  const res = await fetch(`/api/gallery/summaries${qs ? `?${qs}` : ""}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  const data = (await res.json()) as Omit<PageState, "loading" | "error">;
  return { ...data, loading: false, error: null };
}

function emit(key: string) {
  listeners.get(key)?.forEach((fn) => fn());
}

export function useGalleryQuery(
  params: GalleryQueryParams,
  initialPage?: GalleryPageData,
): PageState & { refetch: () => void } {
  const qs = serialize(params);
  const key = qs;
  const empty: PageState = {
    items: [], total: 0, page: params.page ?? 1,
    pageSize: params.pageSize ?? 24, loading: true, error: null,
  };
  const seeded: PageState | undefined = initialPage
    ? { ...initialPage, loading: false, error: null }
    : undefined;
  const [result, setResult] = useState<{ key: string; value: PageState }>(() => ({
    key, value: seeded ?? empty,
  }));

  const load = useCallback(async (): Promise<PageState> => {
    const existing = inFlight.get(key);
    if (existing) return existing;
    const p = fetchPage(key, qs)
      .then((fresh) => {
        // Bound client memory; a query is revalidated on every navigation.
        if (pageCache.size >= 50 && !pageCache.has(key)) {
          const oldest = pageCache.keys().next().value;
          if (oldest !== undefined) pageCache.delete(oldest);
        }
        pageCache.set(key, fresh);
        emit(key);
        return fresh;
      })
      .catch((): PageState => ({
        items: [], total: 0, page: 1, pageSize: params.pageSize ?? 24,
        loading: false, error: "The gallery could not be loaded right now.",
      }))
      .finally(() => inFlight.delete(key));
    inFlight.set(key, p);
    return p;
  }, [key, qs, params.pageSize]);

  useEffect(() => {
    let cancelled = false;
    void load().then((fresh) => {
      if (!cancelled) setResult({ key, value: fresh });
    });
    const listener = () => {
      const cached = pageCache.get(key);
      if (cached) setResult({ key, value: cached });
    };
    const set = listeners.get(key) ?? new Set();
    set.add(listener);
    listeners.set(key, set);
    return () => {
      cancelled = true;
      set.delete(listener);
      if (!set.size) listeners.delete(key);
    };
  }, [key, load]);

  const refetch = useCallback(() => void load().then((fresh) => setResult({ key, value: fresh })), [key, load]);
  const view = result.key === key ? result.value : seeded ?? empty;
  return { ...view, refetch };
}

// â”€â”€ Facets â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

let facetsCache: GalleryFacets | null = null;
let facetsInFlight: Promise<GalleryFacets> | null = null;
const facetListeners = new Set<() => void>();

async function fetchFacets(): Promise<GalleryFacets> {
  const res = await fetch("/api/gallery/facets", { cache: "no-store" });
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  const data = (await res.json()) as { facets: GalleryFacets };
  facetsCache = data.facets;
  facetListeners.forEach((fn) => fn());
  return data.facets;
}

export function useGalleryFacets(): {
  facets: GalleryFacets | null;
  loading: boolean;
  error: string | null;
  refetch: () => void;
} {
  const [state, setState] = useState<{
    facets: GalleryFacets | null;
    loading: boolean;
    error: string | null;
  }>({ facets: facetsCache, loading: facetsCache === null, error: null });
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const listener = () =>
      mounted.current && setState({ facets: facetsCache, loading: false, error: null });
    facetListeners.add(listener);
    if (!facetsCache && !facetsInFlight) {
      facetsInFlight = fetchFacets().finally(() => {
        facetsInFlight = null;
      });
    }
    facetsInFlight
      ?.then(() => listener())
      .catch(() => mounted.current && setState((s) => ({ ...s, loading: false, error: "x" })));
    return () => {
      mounted.current = false;
      facetListeners.delete(listener);
    };
  }, []);

  const refetch = useCallback(() => {
    void fetchFacets();
  }, []);

  return useMemo(
    () => ({
      facets: state.facets,
      loading: state.loading,
      error: state.error ? "The gallery could not be loaded right now." : null,
      refetch,
    }),
    [state.facets, state.loading, state.error, refetch],
  );
}
