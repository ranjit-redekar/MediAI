import { useState } from 'react';
import { excerpts } from '../../lib/operations';

export function DocumentNotes() {
  const [note, edit] = useState('');
  const [result, show] = useState(false);
  const [error, warn] = useState('');
  return (
    <details className="rounded-2xl bg-primary/5 p-4 text-sm">
      <summary className="font-semibold cursor-pointer">Summarize a text document</summary>
      <p className="my-3 text-app-muted">
        Local excerpts only. Use synthetic text. Important context may be omitted. Check the original before
        use.
      </p>
      <input
        type="file"
        className="w-full mb-3"
        accept="text/plain,.txt"
        aria-label="Load plain text"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          show(false);
          warn('');
          edit('');
          if (file.size > 32000 || !file.name.toLowerCase().endsWith('.txt')) {
            warn('Choose a .txt file up to 32 KB.');
            return;
          }
          try {
            edit(await file.text());
          } catch {
            warn('Unable to read document.');
          }
        }}
      />
      <textarea
        className="ops-input w-full"
        rows={5}
        placeholder="Paste a note…"
        aria-label="Document text"
        maxLength={32000}
        value={note}
        onChange={(e) => {
          show(false);
          edit(e.target.value);
          warn('');
        }}
      />
      {error && <p role="alert">{error}</p>}
      <button className="ops-pill mt-2" disabled={!note.trim()} onClick={() => show(true)}>
        Extract highlights
      </button>
      {result && (
        <div aria-live="polite">
          {excerpts(note).map((s) => (
            <p key={s.i} className="my-3 break-words">
              <strong>Source {s.i + 1} · </strong>
              {s.text}
            </p>
          ))}
        </div>
      )}
    </details>
  );
}
