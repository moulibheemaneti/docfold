/**
 * Syntax highlighting for fenced code blocks, done once when a document is loaded (never in the
 * browser). Shiki colours the code with GitHub's light and dark themes; each coloured token gets
 * both colours as CSS variables (`--hl`, `--hl-dark`) and the stylesheet picks one.
 */

import { bundledLanguages, createHighlighter, type Highlighter } from "shiki";
import { decodeEntities, escapeHtml } from "../shared/html";

const THEMES = { light: "github-light-default", dark: "github-dark-default" } as const;

/** A fenced block as Bun.markdown renders it: the language is the first word after the fence. */
const CODE_BLOCK = /<pre><code class="language-([^"]+)">([^<]*)<\/code><\/pre>/g;

let highlighter: Promise<Highlighter> | undefined;
const loading = new Map<string, Promise<boolean>>();

/** Loads a language's grammar on first use. False when Shiki doesn't know the language. */
const loadLanguage = (lang: string): Promise<boolean> => {
  let loaded = loading.get(lang);
  if (!loaded) {
    loaded = Object.hasOwn(bundledLanguages, lang)
      ? (highlighter ??= createHighlighter({ themes: Object.values(THEMES), langs: [] }))
          .then((shiki) => shiki.loadLanguage(lang as keyof typeof bundledLanguages))
          .then(() => true)
      : Promise.resolve(false);
    loading.set(lang, loaded);
  }
  return loaded;
};

/** Other style keys Shiki may set on a token (italic comments, bold keywords…), passed through. */
const FONT_STYLES = ["font-style", "font-weight", "text-decoration"];

const highlight = (shiki: Highlighter, code: string, lang: string): string => {
  const { tokens, fg = "" } = shiki.codeToTokens(code, { lang: lang as keyof typeof bundledLanguages, themes: THEMES });
  // The block's own text colour, e.g. "#24292E;--shiki-dark:#E1E4E8": tokens in it need no <span>.
  const plain = fg.split(";")[0]?.toLowerCase();

  return tokens
    .map((line) =>
      line
        .map((token) => {
          const text = escapeHtml(token.content);
          const style = (token.htmlStyle ?? {}) as Record<string, string>;
          const light = style.color;
          const dark = style["--shiki-dark"];
          if (!light || !dark || !token.content.trim() || light.toLowerCase() === plain) return text;
          const fonts = FONT_STYLES.flatMap((key) => (style[key] ? [`;${key}:${style[key]}`] : [])).join("");
          return `<span style="--hl:${light};--hl-dark:${dark}${fonts}">${text}</span>`;
        })
        .join(""),
    )
    .join("\n");
};

/**
 * Colours the fenced code blocks in rendered markdown. Blocks without a language, or in one Shiki
 * doesn't know, are left as they are; so is a block that fails to highlight. The text of a block
 * never changes, only the markup around it.
 */
export const highlightCode = async (markup: string): Promise<string> => {
  const blocks = [...markup.matchAll(CODE_BLOCK)];
  if (!blocks.length) return markup;

  const known = new Map<string, boolean>();
  for (const lang of new Set(blocks.map((block) => block[1]!.toLowerCase()))) {
    known.set(lang, await loadLanguage(lang).catch(() => false));
  }
  if (![...known.values()].some(Boolean)) return markup;
  const shiki = await highlighter!;

  return markup.replace(CODE_BLOCK, (block, language: string, escaped: string) => {
    const lang = language.toLowerCase();
    if (!known.get(lang)) return block;
    try {
      // Tokenise without the fence's closing newline, and put it back after.
      const code = decodeEntities(escaped);
      const body = code.endsWith("\n") ? code.slice(0, -1) : code;
      return `<pre><code class="language-${language}">${highlight(shiki, body, lang)}${code.endsWith("\n") ? "\n" : ""}</code></pre>`;
    } catch {
      return block;
    }
  });
};
