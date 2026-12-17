import { useEffect, useState, type FormEvent } from "react";
import { ApiError, createRequest } from "@/lib/client/api";
import {
  CATEGORIES,
  PRIORITIES,
  type Actor,
  type Category,
  type Priority,
  type RequestDraft,
  type RequestItem,
} from "@/lib/client/types";

export interface AiDraft {
  id: number;
  draft: RequestDraft;
}

interface Props {
  actor: Actor;
  aiDraft: AiDraft | null;
  onCreated: (item: RequestItem) => void;
  onError: (error: ApiError | Error) => void;
}

export default function CreateRequestForm({ actor, aiDraft, onCreated, onError }: Props) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<Category>("Other");
  const [priority, setPriority] = useState<Priority>("Medium");
  const [fromAi, setFromAi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({});
  const [formErrors, setFormErrors] = useState<string[]>([]);

  // A new AI draft replaces the form values; the user can still edit everything before saving.
  useEffect(() => {
    if (!aiDraft) return;
    setTitle(aiDraft.draft.title);
    setDescription(aiDraft.draft.description);
    setCategory(aiDraft.draft.category);
    setPriority(aiDraft.draft.priority);
    setFieldErrors({});
    setFormErrors([]);
    setFromAi(true);
  }, [aiDraft]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFieldErrors({});
    setFormErrors([]);
    try {
      const created = await createRequest(actor, { title, description, category, priority });
      setTitle("");
      setDescription("");
      setCategory("Other");
      setPriority("Medium");
      setFromAi(false);
      onCreated(created);
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.details) {
          setFieldErrors(error.details.fieldErrors);
          setFormErrors(error.details.formErrors);
        }
        onError(error);
      } else {
        onError(error instanceof Error ? error : new Error("Something went wrong."));
      }
    } finally {
      setBusy(false);
    }
  }

  const titleErrors = fieldErrors.title ?? [];
  const descriptionErrors = fieldErrors.description ?? [];

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="New request">
      <h2>New request</h2>

      {fromAi ? (
        <p className="notice" role="status">
          Filled in by AI. Check every field before you create the request.
        </p>
      ) : null}

      {formErrors.length > 0 ? (
        <ul className="field-error" role="alert">
          {formErrors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      ) : null}

      <div className="field">
        <label htmlFor="title">Title</label>
        <input
          id="title"
          name="title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-invalid={titleErrors.length > 0}
          aria-describedby="title-hint title-errors"
          autoComplete="off"
        />
        <p id="title-hint" className="hint">
          1–100 characters ({title.trim().length}/100)
        </p>
        <ul id="title-errors" className="field-error">
          {titleErrors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      </div>

      <div className="field">
        <label htmlFor="description">Description</label>
        <textarea
          id="description"
          name="description"
          rows={5}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          aria-invalid={descriptionErrors.length > 0}
          aria-describedby="description-hint description-errors"
        />
        <p id="description-hint" className="hint">
          1–1000 characters ({description.trim().length}/1000)
        </p>
        <ul id="description-errors" className="field-error">
          {descriptionErrors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="category">Category</label>
          <select id="category" value={category} onChange={(e) => setCategory(CATEGORIES.find((c) => c === e.target.value) ?? "Other")}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="priority">Priority</label>
          <select id="priority" value={priority} onChange={(e) => setPriority(PRIORITIES.find((p) => p === e.target.value) ?? "Medium")}>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? "Creating…" : "Create request"}
      </button>
    </form>
  );
}
