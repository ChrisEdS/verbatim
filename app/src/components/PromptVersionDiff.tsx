import React from 'react';
import { DiffLine } from '../services/promptLibrary';

export const PromptVersionDiff: React.FC<{ lines: DiffLine[] }> = ({ lines }) => {
  if (!lines.length) return null;
  return (
    <pre className="prompt-studio-result" aria-label="Diff">
      {lines.map((line, index) => (
        <div
          key={`${index}-${line.type}`}
          className={
            line.type === 'add' ? 'prompt-studio-diff-add' : line.type === 'del' ? 'prompt-studio-diff-del' : undefined
          }
        >
          {line.type === 'add' ? '+' : line.type === 'del' ? '-' : ' '} {line.text}
        </div>
      ))}
    </pre>
  );
};
