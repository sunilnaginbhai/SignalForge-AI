function splitSentences(text: string): string[] {
  return text
    .split(/(?<!\d)(?<=[.!?])\s+(?=[A-Z])|;\s+(?=[A-Z0-9])/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

export function StructuredText({
  text,
  className = ''
}: {
  text: string;
  className?: string;
}) {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  return (
    <div className={`structured-text ${className}`.trim()}>
      {paragraphs.map((paragraph, index) => {
        const sentences = splitSentences(paragraph);
        return sentences.length > 1 ? (
          <ul key={`${index}-${paragraph.slice(0, 24)}`}>
            {sentences.map((sentence, sentenceIndex) => (
              <li key={`${sentenceIndex}-${sentence.slice(0, 24)}`}>{sentence}</li>
            ))}
          </ul>
        ) : (
          <p key={`${index}-${paragraph.slice(0, 24)}`}>{paragraph}</p>
        );
      })}
    </div>
  );
}
