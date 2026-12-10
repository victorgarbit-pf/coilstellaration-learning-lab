export function CodeBlock({ code, label }: { code: string; label?: string }) {
  return (
    <figure className="code-block">
      {label && <figcaption>{label}</figcaption>}
      <pre>
        <code>{code.trim()}</code>
      </pre>
    </figure>
  );
}
