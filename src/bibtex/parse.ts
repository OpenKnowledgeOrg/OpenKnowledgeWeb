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
// Hard limits, so that no file can freeze the tab: entries (broken ones too), the text of
// one value and of all values together, each after abbreviations from @string are put in.
export const MAX_ENTRIES = 10_000;
const MAX_VALUE = 100_000;
const EXPANDED = (length: number) => 2 * length + 1_000_000;

/** Thrown for a broken entry. Not an Error, since recording a stack for each would be slow. */
class Broken {
  readonly message: string;
  constructor(message: string) {
    this.message = message;
  }
}

/** Thrown when a file is beyond a hard limit and is not read at all. */
export class TooLarge {
  readonly message: string;
  constructor(message: string) {
    this.message = message;
  }
}

/** Reads UTF-8, or Windows-1252 if the bytes are not UTF-8, as older reference managers wrote. */
export function decode(bytes: ArrayBuffer): { text: string; legacy: boolean } {
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), legacy: false };
  } catch {
    return { text: new TextDecoder("windows-1252").decode(bytes), legacy: true };
  }
}

/** Positions of the matching closing brace of each opening one, or -1, found in one pass. */
function braceMatches(text: string): Int32Array {
  const matches = new Int32Array(text.length).fill(-1);
  const open = new Int32Array(text.length);
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 92) i++; // a backslash escapes the next character
    else if (c === 123) open[depth++] = i;
    else if (c === 125 && depth) matches[open[--depth]!] = i;
  }
  return matches;
}

/**
 * Every value is read in time proportional to its length: braces are matched once for the whole file,
 * a quote or parenthesis is found by jumping over braced (and, for a parenthesis, quoted) parts and
 * remembering where each jump led,
 * and a broken entry is skipped whole or up to the next line that starts with "@". So no part of the
 * file is read again and again, however it is broken.
 */
export function parseBibtex(text: string): { entries: BibEntry[]; problems: BibProblem[] } {
  let expanded = 0;
  const entries: BibEntry[] = [];
  const problems: BibProblem[] = [];
  const strings = new Map(MONTHS.map((month, i) => [month, String(i + 1)]));
  const matches = braceMatches(text);
  // The next quote, parenthesis, brace or backslash at or after each position.
  const special = new Int32Array(text.length + 1).fill(text.length);
  for (let i = text.length - 1; i >= 0; i--) {
    const c = text.charCodeAt(i); // " ( ) { } \
    special[i] = c === 34 || c === 40 || c === 41 || c === 123 || c === 125 || c === 92 ? i : special[i + 1]!;
  }
  // Where a search for a closing quote or parenthesis from a position ended, -1 if it failed, -2 if not
  // known yet. Typed arrays, since a broken file can make millions of such positions.
  const found: Record<'"' | ")", Int32Array | undefined> = { '"': undefined, ")": undefined };
  let at = 0;
  let end = text.length; // the end of the current entry, which no value may pass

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
    while (at < end && /\s/.test(text.charAt(at))) at++;
  };
  const name = () => {
    const match = /^[^\s"#%'(),={}]+/.exec(text.slice(at, Math.min(end, at + 256)));
    if (!match) fail("Expected a name");
    at += match![0].length;
    return match![0];
  };
  /** The position of the closing character at brace depth 0 from ``from``, or -1. */
  const closing = (close: '"' | ")", from: number): number => {
    const memo = (found[close] ??= new Int32Array(text.length + 1).fill(-2));
    // The same jumps twice: to find the result, then to remember it for every position passed.
    const walk = (visit: (i: number) => number | undefined): number => {
      let i = special[Math.min(from, text.length)]!;
      for (;;) {
        const stop = visit(i);
        if (stop !== undefined) return stop;
        const c = text.charAt(i);
        if (i >= text.length || c === "}") return -1;
        if (c === close) return i;
        if (c === "\\") i += 2;
        else if (c === "{") {
          if (matches[i] === -1) return -1;
          i = matches[i]! + 1;
        } else if (c === '"' && close === ")") {
          // A parenthesis in a quoted value does not end the entry.
          const quote = closing('"', i + 1);
          if (quote === -1) return -1;
          i = quote + 1;
        } else i++;
        i = special[Math.min(i, text.length)]!;
      }
    };
    const result = walk((i) => (memo[i]! !== -2 ? memo[i] : undefined));
    walk((i) => {
      if (memo[i]! !== -2) return memo[i];
      memo[i] = result;
      return undefined;
    });
    return result;
  };
  const braced = () => {
    const stop = matches[at]!;
    if (stop === -1 || stop >= end) fail("A brace is not closed");
    const content = text.slice(at + 1, stop);
    at = stop + 1;
    return content;
  };
  const quoted = () => {
    const stop = closing('"', at + 1);
    if (stop === -1 || stop >= end) fail("A quote is not closed");
    const content = text.slice(at + 1, stop);
    at = stop + 1;
    return content;
  };
  const value = () => {
    const parts: string[] = [];
    let length = 0;
    do {
      space();
      let part: string;
      if (text[at] === "{") part = braced();
      else if (text[at] === '"') part = quoted();
      else {
        const word = name();
        part = /^\d+$/.test(word) ? word : strings.get(word.toLowerCase()) ?? fail(`Unknown abbreviation "${word}"`);
      }
      length += part.length;
      if (length > MAX_VALUE) fail(`A value is longer than ${MAX_VALUE.toLocaleString("en")} characters`);
      parts.push(part);
      space();
    } while (text[at] === "#" && ++at);
    expanded += length;
    if (expanded > EXPANDED(text.length)) throw new TooLarge("Its abbreviations make too much text. Check the @string entries.");
    return parts.join("");
  };

  while ((at = text.indexOf("@", at)) !== -1) {
    // Text between entries is a comment, an e-mail address in it too.
    if (!/^@\s*[A-Za-z]+\s*[{(]/.test(text.slice(at, at + 64))) {
      at++;
      continue;
    }
    // Broken entries count too: each is listed.
    if (entries.length + problems.length >= MAX_ENTRIES) {
      throw new TooLarge(`It has more than ${MAX_ENTRIES.toLocaleString("en")} entries. Split it and import the parts.`);
    }
    const start = at++;
    end = text.length;
    let key: string | null = null;
    let after = -1; // where the entry ends, once known
    try {
      space();
      const type = name().toLowerCase();
      space();
      const open = text[at];
      const close = open === "{" ? "}" : ")";
      after = open === "{" ? matches[at]! : closing(")", at + 1);
      if (after === -1) fail(open === "{" ? "A brace is not closed" : "A parenthesis is not closed");
      end = after;
      at++;
      if (type === "comment" || type === "preamble") {
        at = after + 1;
        continue;
      }
      space();
      if (type === "string") {
        const macro = name().toLowerCase();
        space();
        if (text[at++] !== "=") fail("Expected = in @string");
        strings.set(macro, value());
        if (at !== end) fail("Expected the end of @string");
        at = after + 1;
        continue;
      }
      key = name();
      space();
      const fields: Record<string, string> = {};
      while (text[at] === ",") {
        at++;
        space();
        if (at === end) break;
        const field = name().toLowerCase();
        space();
        if (text[at++] !== "=") fail(`Expected = after ${field}`);
        fields[field] = value();
      }
      if (at !== end || text[at] !== close) fail("Expected a comma or the end of the entry");
      entries.push({ type, key, line: lineAt(start), fields });
      at = after + 1;
    } catch (error) {
      if (!(error instanceof Broken)) throw error;
      problems.push({ line: lineAt(start), key, message: error.message });
      if (after !== -1) at = after + 1;
      else {
        // Go on with the next entry that starts a line.
        const next = /\n[ \t]*@/g;
        next.lastIndex = start + 1;
        at = next.exec(text) ? next.lastIndex - 1 : text.length;
      }
    }
  }
  return { entries, problems };
}

const ACCENTS: Record<string, string> = {
  '"': "\u0308", "'": "\u0301", "`": "\u0300", "^": "\u0302", "~": "\u0303", "=": "\u0304", ".": "\u0307",
  u: "\u0306", v: "\u030c", H: "\u030b", c: "\u0327", k: "\u0328", r: "\u030a", d: "\u0323", b: "\u0331",
};
const GREEK = "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon phi chi psi omega".split(" ");
const LETTERS: Record<string, string> = {
  ss: "ß", o: "ø", O: "Ø", ae: "æ", AE: "Æ", oe: "œ", OE: "Œ", aa: "å", AA: "Å", l: "ł", L: "Ł", i: "ı", j: "ȷ",
  // Greek letters as titles in the index write them, α rather than "alpha".
  ...Object.fromEntries(GREEK.flatMap((name, i) => {
    const small = String.fromCharCode(0x3b1 + i + (i > 16 ? 1 : 0));
    const capital = String.fromCharCode(0x391 + i + (i > 16 ? 1 : 0));
    return [[name, small], [name[0]!.toUpperCase() + name.slice(1), capital]];
  })),
  varepsilon: "ε", vartheta: "θ", varphi: "φ", varrho: "ρ", varsigma: "ς", varpi: "π",
  times: "×", pm: "±", cdot: "·", leq: "≤", le: "≤", geq: "≥", ge: "≥", neq: "≠", infty: "∞", to: "→",
  rightarrow: "→", leftarrow: "←", approx: "≈", sim: "∼", deg: "°", ell: "ℓ", partial: "∂", nabla: "∇",
  // Function names in maths keep their word and a space.
  ...Object.fromEntries("log ln exp sin cos tan max min lim det sup inf arg".split(" ").map((f) => [f, `${f} `])),
};

/** Plain text from a LaTeX value: accents become letters, commands and braces go. */
export function plain(value: string): string {
  return value
    // Simple maths keeps its content: $H_2O$ becomes H2O.
    .replace(/\$([^$]*)\$/g, (_, math: string) => `{${math.replace(/(?<!\\)[\^_]/g, "")}}`)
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
