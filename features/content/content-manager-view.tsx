"use client";

import { useState } from "react";
import { ContentEntryEditor } from "@/features/content/content-entry-editor";
import { ContentEntryList } from "@/features/content/content-entry-list";
import type { Entry } from "@/types/content";

/**
 * Content Manager entry point: the list owns the filters, the editor owns the
 * form for one entry. Both screens live in their own modules.
 */
export function ContentManagerView() {
  const [editor, setEditor] = useState<Entry | null>(null);

  if (editor) {
    return (
      <ContentEntryEditor
        key={editor.id}
        entry={editor}
        onClose={() => setEditor(null)}
      />
    );
  }

  return <ContentEntryList onCreate={setEditor} onOpen={setEditor} />;
}
