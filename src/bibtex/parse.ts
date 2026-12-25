/** A forgiving BibTeX reader: a broken entry is reported and skipped, the others are kept. */

export interface BibEntry {
  type: string;
  key: string;
  line: number;
  fields: Record<string, string>;
}

export interface BibProblem {
  line: number;
  key: string | null;
  message: string;
}

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");

class Broken extends Error {}

/** Reads UTF-8, or Windows-1252 if the bytes are not UTF-8, as older reference managers wrote. */
export function decode(bytes: ArrayBuffer): { text: string; legacy: boolean } {
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), legacy: false };
  } catch {
    return { text: new TextDecoder("windows-1252").decode(bytes), legacy: true };
  }
}

export function parseBibtex(text: string): { entries: BibEntry[]; problems: BibProblem[] } {
  const entries: BibEntry[] = [];
  const problems: BibProblem[] = [];
  const strings = new Map(MONTHS.map((month, i) => [month, String(i + 1)]));
  let at = 0;

  // Counted on from the last entry, since files can be large.
  let counted = 0;
  let line = 1;
  const lineAt = (position: number) => {
    for (; counted < position; counted++) if (text[counted] === "\n") line++;
    return line;
  };
  const fail = (message: string): never => {
    throw new Broken(message);
  };
  const space = () => {
    while (at < text.length && /\s/.test(text.charAt(at))) at++;
  };
  const name = () => {
    const match = /^[^\s"#%'(),={}]+/.exec(text.slice(at, at + 256));
    if (!match) fail("Expected a name");
    at += match![0].length;
    return match![0];
  };
  /** From an opening brace to its match, with the braces inside kept. */
  const braced = () => {
    let depth = 0;
    const start = at;
    for (; at < text.length; at++) {
      if (text[at] === "\\") at++;
      else if (text[at] === "{") depth++;
      else if (text[at] === "}" && --depth === 0) return text.slice(start + 1, at++);
      else if (text[at] === "@" && depth === 1 && /\n\s*$/.test(text.slice(Math.max(0, at - 80), at))) break;
    }
    return fail("A brace is not closed");
  };
  const quoted = () => {
    let depth = 0;
    const start = ++at;
    for (; at < text.length; at++) {
      if (text[at] === "\\") at++;
      else if (text[at] === "{") depth++;
      else if (text[at] === "}") depth--;
      else if (text[at] === '"' && depth === 0) return text.slice(start, at++);
      else if (text[at] === "\n" && /^\s*@/.test(text.slice(at + 1, at + 80)) && depth === 0) break;
    }
    return fail("A quote is not closed");
  };
  const value = () => {
    const parts: string[] = [];
    do {
      space();
      if (text[at] === "{") parts.push(braced());
      else if (text[at] === '"') parts.push(quoted());
      else {
        const word = name();
        if (/^\d+$/.test(word)) parts.push(word);
        else parts.push(strings.get(word.toLowerCase()) ?? fail(`Unknown abbreviation "${word}"`));
      }
      space();
    } while (text[at] === "#" && ++at);
    return parts.join("");
  };

  while ((at = text.indexOf("@", at)) !== -1) {
    // Text between entries is a comment, an e-mail address in it too.
    if (!/^@\s*[A-Za-z]+\s*[{(]/.test(text.slice(at, at + 64))) {
      at++;
      continue;
    }
    const start = at++;
    let key: string | null = null;
    try {
      space();
      const type = name().toLowerCase();
      space();
      const open = text[at];
      if (open !== "{" && open !== "(") fail("Expected { after the entry type");
      const close = open === "{" ? "}" : ")";
      if (type === "comment" || type === "preamble") {
        if (open === "{") braced();
        else at = text.indexOf(")", at) + 1 || fail("A parenthesis is not closed");
        continue;
      }
      at++;
      space();
      if (type === "string") {
        const macro = name().toLowerCase();
        space();
        if (text[at++] !== "=") fail("Expected = in @string");
        strings.set(macro, value());
        if (text[at++] !== close) fail("Expected the end of @string");
        continue;
      }
      key = name();
      space();
      const fields: Record<string, string> = {};
      while (text[at] === ",") {
        at++;
        space();
        if (text[at] === close) break;
        const field = name().toLowerCase();
        space();
        if (text[at++] !== "=") fail(`Expected = after ${field}`);
        fields[field] = value();
      }
      if (text[at++] !== close) fail("Expected a comma or the end of the entry");
      entries.push({ type, key, line: lineAt(start), fields });
    } catch (error) {
      if (!(error instanceof Broken)) throw error;
      problems.push({ line: lineAt(start), key, message: error.message });
      // Go on with the next entry that starts a line.
      const next = /\n[ \t]*@/g;
      next.lastIndex = start + 1;
      at = next.exec(text) ? next.lastIndex - 1 : text.length;
    }
  }
  return { entries, problems };
}

const ACCENTS: Record<string, string> = {
  '"': "\u0308", "'": "\u0301", "`": "\u0300", "^": "\u0302", "~": "\u0303", "=": "\u0304", ".": "\u0307",
  u: "\u0306", v: "\u030c", H: "\u030b", c: "\u0327", k: "\u0328", r: "\u030a", d: "\u0323", b: "\u0331",
};
const LETTERS: Record<string, string> = {
  ss: "ß", o: "ø", O: "Ø", ae: "æ", AE: "Æ", oe: "œ", OE: "Œ", aa: "å", AA: "Å", l: "ł", L: "Ł", i: "ı", j: "ȷ",
};

/** Plain text from a LaTeX value: accents become letters, commands and braces go. */
export function plain(value: string): string {
  return value
    .replace(/\\([A-Za-z]+)(?![A-Za-z])\s*(?:\{\})?/g, (whole, command: string) => LETTERS[command] ?? whole)
    .replace(/\\(["'`^~=.])\s*(?:\{\s*([^\s{}\\])\s*\}|([^\s{}\\]))/g, (_, accent: string, a?: string, b?: string) => (a ?? b ?? "") + (ACCENTS[accent] ?? ""))
    .replace(/\\([uvHckrdb])(?:\s*\{\s*([^\s{}\\])\s*\}|\s+([A-Za-z]))/g, (_, accent: string, a?: string, b?: string) => (a ?? b ?? "") + (ACCENTS[accent] ?? ""))
    .replace(/ı(?=[\u0300-\u036f])/g, "i")
    .replace(/``/g, "“")
    .replace(/''/g, "”")
    .replace(/---/g, "—")
    .replace(/--/g, "–")
    .replace(/\\([&%$#_{}])/g, "$1")
    .replace(/\\[A-Za-z]+\*?\s*/g, "")
    .replace(/\\./g, "")
    .replace(/[{}$]/g, "")
    .replace(/~/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .normalize("NFC");
}
