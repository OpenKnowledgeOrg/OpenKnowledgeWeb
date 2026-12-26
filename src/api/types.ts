/** Wire types for the v1 paper routes. Keep in step with the backend contract. */

export type Flow = "paper" | "topic";

/** The body of `POST /api/v1/papers`. Leave a field out instead of sending null. */
export interface SearchRequest {
  q: string;
  flow: Flow;
  limit: number;
  offset: number;
  sort?: "relevance" | "year_desc" | "citations_desc";
  citation_min?: number;
  citation_max?: number;
  year_from?: number;
  year_to?: number;
  open_access?: boolean;
}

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
  /** The abstract and TLDR are withheld, whether or not this paper has them. */
  text_hidden: boolean;
  reference_count: number | null;
  authors: (string | null)[] | null;
  /** Semantic Scholar's IDs in the order of `authors`. Missing from servers before author pages. */
  author_ids?: (string | null)[] | null;
  /** On an author's page, that author's name on this paper, even after the names in `authors`. */
  matched_author_name?: string | null;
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
  citation?: {
    authors: (string | null)[];
    journal: string | null;
    volume: string | null;
    pages: string | null;
    publication_date: string | null;
    publication_types: string[];
  } | null;
  snapshot: string;
  abstract_truncated: boolean;
  tldr_truncated: boolean;
}

export interface SearchMeta {
  flow: Flow;
  interpretation: Flow | "DOI" | "ArXiv" | "PubMed" | "PubMedCentral" | "MAG" | "ACL" | "DBLP" | "corpusid";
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
  links: Record<string, string>;
}

/** One entry of `POST /api/v1/papers/resolve`. Only these fields of a reference list leave the browser. */
export interface Reference {
  doi?: string;
  arxiv?: string;
  title?: string;
  /** The first author's family name. */
  author?: string;
  year?: number;
}

export interface Resolution {
  status: "matched" | "uncertain" | "not_found" | "not_checked";
  by: "doi" | "arxiv" | "title" | null;
  papers: Paper[];
}

export interface ResolveResponse {
  data: Resolution[];
  snapshot: string | null;
}
