import type { Paper } from "./types";

export interface PaperLink {
  label: string;
  /** The identifier as the source wrote it, for copying. */
  value: string;
  href: string | null;
}

// No "." or ".." between slashes: the browser would drop it and open another address.
const doiPattern = /^10\.\d{4,9}(\.\d+)*\/(?!(.*\/)?\.\.?(\/|$))[^\s\p{Cc}\p{Cs}]+$/u;
const arxivPattern = /^(\d{4}\.\d{4,5}|[a-z][a-z.-]*\/\d{7})(v[1-9]\d*)?$/i;
const pmidPattern = /^[1-9]\d{0,8}$/;
const corpusPattern = /^(0|[1-9]\d{0,19})$/;

/** Builds the URL only from an identifier of the expected form, so no other scheme or host can slip in. */
function link(label: string, value: string | null, pattern: RegExp, url: (value: string) => string) {
  if (!value) return null;
  return { label, value, href: pattern.test(value) ? url(value) : null };
}

export function doiLink(doi: string | null) {
  return link("DOI", doi, doiPattern, (value) => "https://doi.org/" + value.split("/").map(encodeURIComponent).join("/"));
}

/** The search that finds only this paper. */
export const paperSearch = (id: string) => `corpusid:${id}`;

export function paperUrl(id: string) {
  return `${import.meta.env.BASE_URL}#q=${encodeURIComponent(paperSearch(id))}`;
}

/** Links that exist for this paper, in reading order. An identifier of the wrong form keeps its row but gets no link. */
export function paperLinks(paper: Pick<Paper, "id" | "ids">): PaperLink[] {
  const { doi, arxiv, pmid } = paper.ids;
  return [
    doiLink(doi),
    link("arXiv", arxiv, arxivPattern, (value) => `https://arxiv.org/abs/${value}`),
    link("PubMed", pmid, pmidPattern, (value) => `https://pubmed.ncbi.nlm.nih.gov/${value}/`),
    link("Semantic Scholar", paper.id, corpusPattern, (value) => `https://api.semanticscholar.org/CorpusID:${value}`),
  ].filter((item) => item !== null);
}
