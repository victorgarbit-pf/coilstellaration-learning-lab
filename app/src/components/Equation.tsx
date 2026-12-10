import katex from "katex";
import "katex/dist/katex.min.css";
import { useMemo } from "react";

export function Equation({ tex, display = true }: { tex: string; display?: boolean }) {
  const html = useMemo(
    () => katex.renderToString(tex, { displayMode: display, throwOnError: false, output: "html" }),
    [tex, display],
  );
  return display ? (
    <div className="equation" dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <span dangerouslySetInnerHTML={{ __html: html }} />
  );
}
