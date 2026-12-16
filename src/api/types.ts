/** Wire types for the v1 paper routes. Keep in step with the backend contract. */

export type Flow = "paper" | "topic";

export interface PaperIds {
  doi: string | null;
  arxiv: string | null;
  pmid: string | null;
}

export interface Paper {
  id: string;
  title: string | null;
  abstract: string | null;
  abstract_source: "s2" | "openalex" | null;
  tldr: string | null;
  reference_count: number | null;
  authors: (string | null)[] | null;
  author_count: number | null;
  venue: string | null;
  year: number | null;
  citation_count: number | null;
  open_access: boolean | null;
  retracted: boolean | null;
  ids: PaperIds;
  source: "s2";
  release: string | null;
  licence: string | null;
}

export interface PaperDetail extends Paper {
  snapshot: string;
  abstract_truncated: boolean;
  tldr_truncated: boolean;
}

export interface SearchMeta {
  flow: Flow;
  /** How the backend read the query: "paper", "topic", "DOI", "ArXiv", "PubMed", … */
  interpretation: string;
  total: number;
  total_relation: "eq" | "gte";
  limit: number;
  offset: number;
  next_offset: number | null;
  snapshot: string | null;
}

export interface SearchResponse {
  data: Paper[];
  meta: SearchMeta;
  links: Record<string, unknown>;
}
