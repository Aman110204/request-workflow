import { useState, type FormEvent } from "react";
import { ApiError, createRequest } from "@/lib/client/api";
import type { Actor, RequestItem } from "@/lib/client/types";

interface Props {
  actor: Actor;
  onCreated: (item: RequestItem) => void;
  onError: (error: ApiError | Error) => void;
}

export default function CreateRequestForm({ actor, onCreated, onError }: Props) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({});
  const [formErrors, setFormErrors] = useState<string[]>([]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFieldErrors({});
    setFormErrors([]);
    try {
      const created = await createRequest(actor, { title, description });
      setTitle("");
      setDescription("");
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

      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? "Creating…" : "Create request"}
      </button>
    </form>
  );
}
