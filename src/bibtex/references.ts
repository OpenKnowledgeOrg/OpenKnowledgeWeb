import type { Reference } from "../api/types";
import { type BibEntry, plain } from "./parse";

const DOI = /^10\.\d{4,9}\/[^\s\x00-\x1f\x7f\u0085]+$/;
const ARXIV = /^(\d{4}\.\d{4,5}|[a-z][a-z.-]{0,31}\/\d{7})(v[1-9]\d*)?$/i;

// Undo BibTeX grouping and escapes without typesetting identifier punctuation.
function identifier(value = "") {
  return value
    .replace(/^\s*\\(?:url|doi|arxiv)\s*(?=\{)/i, "")
    .replace(/[{}]/g, "")
    .replace(/\\([&%$#_])/g, "$1")
    .trim();
}

function doi(fields: BibEntry["fields"]) {
  const value = identifier(fields.doi)
    .replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, "")
    .trim();
  return DOI.test(value) && value.length <= 256 ? value : undefined;
}

function arxiv(fields: BibEntry["fields"], found?: string) {
  const prefix = (fields.archiveprefix ?? fields.eprinttype ?? "").toLowerCase();
  const candidates = [
    prefix === "arxiv" ? fields.eprint : undefined,
    fields.arxiv,
    /^10\.48550\/arxiv\.(.+)$/i.exec(found ?? "")?.[1],
    /arxiv\.org\/abs\/([^\s?#}]+)/i.exec(fields.url ?? "")?.[1],
  ];
  return candidates.map((value) => identifier(value).replace(/^arxiv:/i, "")).find((value) => value.length <= 64 && ARXIV.test(value));
}

/** Stay below the Hub's 100 estimated_words. Group only known word runs;
 * wide letters, symbols and scripts with different boundaries count separately. */
function fit(text: string, length: number) {
  const words = /(?:(?=[\u0000-\u07ff\u0900-\u097f\uac00-\ud7a3])[\p{L}\p{Nd}\p{M}])+|[\p{L}\p{N}\p{M}\p{S}\p{Cn}‼⁉〰〽\u200c\u200d]/gu;
  let end = 0;
  for (let count = 0; count < 60 && words.exec(text); count++) end = words.lastIndex;
  return text.slice(0, Math.min(end, length))
    .replace(/[\u0000-\u001f\u007f]/g, " ").replace(/[\ud800-\udbff]$/, "").trim();
}

/** Splits where the separator matches outside braces. */
function split(field: string, separator: RegExp) {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < field.length; i++) {
    if (field[i] === "{") depth++;
    else if (field[i] === "}") depth--;
    const match = depth === 0 && separator.exec(field.slice(i, i + 8));
    if (match) {
      parts.push(field.slice(start, i));
      start = i + match[0].length;
      i = start - 1;
    }
  }
  return [...parts, field.slice(start)].map((part) => part.trim()).filter(Boolean);
}

const names = (field: string) => split(field, /^\s+and\s/i);

/** The family name of a BibTeX name: "Last, First", "First Last" or a braced organisation. */
function family(name: string) {
  const parts = split(name, /^,/);
  if (parts.length > 1) return plain(parts[0] ?? "");
  const words = split(name, /^\s+/);
  return plain(words[words.length - 1] ?? "");
}

export interface BibReference {
  entry: BibEntry;
  title: string;
  authors: string;
  year?: number | undefined;
  /** What is sent to match the paper, or nothing if the entry has no DOI, arXiv ID or title. */
  reference?: Reference | undefined;
}

export function bibReference(entry: BibEntry): BibReference {
  const { fields } = entry;
  const title = plain(fields.title ?? "");
  const people = names(fields.author ?? fields.editor ?? "");
  const author = fields.author && people.length && people[0] !== "others" ? fit(family(people[0] ?? ""), 200) : "";
  const year = Number(/^\d{4}/.exec(plain(fields.year ?? fields.date ?? ""))?.[0]) || undefined;
  const found = doi(fields);
  const eprint = arxiv(fields, found);
  const searched = fit(title, 500);
  const reference: Reference = {
    ...(found && { doi: found }),
    ...(eprint && { arxiv: eprint }),
    ...(searched && { title: searched }),
    ...(author && { author }),
    ...(year && { year }),
  };
  return {
    entry,
    title,
    // Consortium papers list thousands of authors; the first ten are enough to recognise it.
    authors: people.slice(0, 10).map(family).join(", ") + (people.length > 10 ? ` and ${(people.length - 10).toLocaleString()} more` : ""),
    year,
    reference: reference.doi || reference.arxiv || reference.title ? reference : undefined,
  };
}
