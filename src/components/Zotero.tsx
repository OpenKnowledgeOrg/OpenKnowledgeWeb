import { useEffect } from "react";
import { paperLinks } from "../api/links";
import type { Paper, PaperDetail } from "../api/types";

// At most the part after the "#" changes. Notify the connector once after React replaces or removes the metadata.
let pending: number;
function notify() {
  clearTimeout(pending);
  pending = window.setTimeout(() => document.dispatchEvent(new Event("ZoteroItemUpdated")));
}

function useDetection(source: Paper | Paper[]) {
  useEffect(() => {
    notify();
    return notify;
  }, [source]);
}

// Search hits have no publication type. Zotero understands OpenURL's document genre.
export function ResultMetadata({ papers }: { papers: Paper[] }) {
  useDetection(papers);
  return (
    <div hidden aria-hidden="true">
      {papers.map(paper => {
        if (!paper.title?.trim()) return null;
        const fields = new URLSearchParams({
          ctx_ver: "Z39.88-2004",
          rft_val_fmt: "info:ofi/fmt:kev:mtx:book",
          "rft.genre": "document",
          "rft.title": paper.title,
        });
        for (const author of paper.authors ?? []) {
          if (author?.trim()) fields.append("rft.au", author);
        }
        if (paper.year) fields.set("rft.date", String(paper.year));
        if (paper.ids.doi) fields.append("rft_id", "info:doi/" + paper.ids.doi);
        const url = paperLinks(paper).find(link => link.href)?.href;
        if (url) fields.append("rft_id", url);
        return <span key={paper.id} className="Z3988" title={fields.toString()} />;
      })}
    </div>
  );
}

function itemType({ citation, venue, ids }: PaperDetail) {
  const types = citation?.publication_types ?? [];
  if (types.includes("Conference")) return "conferencePaper";
  if (types.includes("JournalArticle")) return "journalArticle";
  if (types.includes("Preprint") || /^arxiv\b/i.test(venue ?? "")) return "preprint";
  if (citation?.journal) return "journalArticle";
  return ids.arxiv && !venue ? "preprint" : "document";
}

export function PaperMetadata({ paper }: { paper: PaperDetail }) {
  useDetection(paper);
  useEffect(() => {
    // Embedded Metadata otherwise imports the site's description as a missing abstract.
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!description || paper.abstract) return;
    const original = description.content;
    description.content = "";
    return () => { description.content = original; };
  }, [paper]);

  if (!paper.title?.trim()) return null;
  const { citation, ids } = paper;
  const type = itemType(paper);
  const authors = citation?.authors.some(name => name?.trim()) ? citation.authors : paper.authors;
  const [first, last] = citation?.pages?.split(/\s*[-–—]\s*/, 2) ?? [];
  const fields = {
    "DC.type": type,
    citation_title: paper.title,
    citation_journal_title: type === "journalArticle" && (citation?.journal || paper.venue),
    citation_conference_title: type === "conferencePaper" && paper.venue,
    citation_publication_date: citation?.publication_date || paper.year,
    citation_volume: citation?.volume,
    citation_firstpage: first,
    citation_lastpage: last,
    citation_doi: ids.doi,
    citation_pmid: ids.pmid,
    citation_public_url: paperLinks(paper).find(link => link.href)?.href,
    citation_abstract: paper.abstract,
  };
  return (
    <>
      {Object.entries(fields).map(([name, value]) => value
        ? <meta key={name} name={name} content={String(value)} /> : null)}
      {authors?.map((author, i) => author?.trim()
        ? <meta key={i} name="citation_author" content={author} /> : null)}
    </>
  );
}
