import { useState } from "react";
import { ApiError, extractDraft } from "@/lib/client/api";
import type { Actor, RequestDraft } from "@/lib/client/types";

interface Props {
  actor: Actor;
  onDraft: (draft: RequestDraft) => void;
  onError: (error: ApiError | Error) => void;
}

const EXAMPLE =
  "Hi, our new designer starts Monday 5 Jan and still has no laptop. Could we get a 14-inch MacBook Pro with 32GB RAM, around 2,400 USD? It's quite urgent, she can't work without it.";

export default function ExtractPanel({ actor, onDraft, onError }: Props) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleExtract() {
    setBusy(true);
    try {
      onDraft(await extractDraft(actor, text));
    } catch (error) {
      onError(error instanceof Error ? error : new Error("Something went wrong."));
    } finally {
      setBusy(false);
    }
  }

  const length = text.trim().length;
  return (
    <section className="panel ai-panel" aria-labelledby="ai-heading">
      <h2 id="ai-heading">Draft with AI</h2>
      <p className="hint">Paste an email or message. The AI fills in the form below; you review it before anything is saved.</p>
      <div className="field">
        <label htmlFor="ai-text">Message</label>
        <textarea
          id="ai-text"
          rows={5}
          value={text}
          maxLength={4000}
          onChange={(e) => setText(e.target.value)}
          aria-describedby="ai-count"
        />
        <p id="ai-count" className="hint">
          {length}/4000 characters
        </p>
      </div>
      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={handleExtract} disabled={busy || length < 5}>
          {busy ? "Reading…" : "Draft with AI"}
        </button>
        <button type="button" className="btn btn-outline" onClick={() => setText(EXAMPLE)} disabled={busy}>
          Try an example
        </button>
      </div>
    </section>
  );
}
