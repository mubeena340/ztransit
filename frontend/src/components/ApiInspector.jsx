import React, { useState } from 'react';
import { Code2, ChevronDown, ChevronUp } from 'lucide-react';

/**
 * Displays live third-party API metadata & raw JSON response samples
 * so reviewers can verify real API communication.
 */
export default function ApiInspector({ apiMeta, title = 'Live Third-Party API Response' }) {
  const [open, setOpen] = useState(false);

  if (!apiMeta) return null;

  return (
    <div className="api-inspector">
      <button
        type="button"
        className="api-inspector-toggle"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="api-inspector-title">
          <Code2 size={16} />
          <span>{title}</span>
          {apiMeta.provider && <span className="badge">{apiMeta.provider}</span>}
          {apiMeta.cached && <span className="badge badge-muted">Cached</span>}
        </span>
        {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>

      {open && (
        <pre className="api-inspector-pre">
          {JSON.stringify(apiMeta, null, 2)}
        </pre>
      )}
    </div>
  );
}
