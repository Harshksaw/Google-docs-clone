"use client";

import { type Editor, useEditorState } from '@tiptap/react';
import { Bold, Italic, List, ListOrdered, Redo2, Underline, Undo2 } from 'lucide-react';
import type { ReactNode } from 'react';

// Only rendered in the browser (the editor does not render on the server), so navigator exists.
const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent);
const shortcut = (key: string) => (isMac ? `⌘${key}` : `Ctrl+${key}`);

export function Toolbar({ editor }: { editor: Editor }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      block: ([1, 2, 3] as const).find((level) => e.isActive('heading', { level })) ?? 0,
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      bulletList: e.isActive('bulletList'),
      orderedList: e.isActive('orderedList'),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  function setBlock(level: number) {
    const chain = editor.chain().focus();
    if (level === 1 || level === 2 || level === 3) chain.setHeading({ level }).run();
    else chain.setParagraph().run();
  }

  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      <Tool label={`Undo (${shortcut('Z')})`} disabled={!state.canUndo} onClick={() => editor.chain().focus().undo().run()}>
        <Undo2 size={18} />
      </Tool>
      <Tool label="Redo" disabled={!state.canRedo} onClick={() => editor.chain().focus().redo().run()}>
        <Redo2 size={18} />
      </Tool>
      <span className="separator" />
      <select aria-label="Text style" value={state.block} onChange={(event) => setBlock(Number(event.target.value))}>
        <option value={0}>Normal text</option>
        <option value={1}>Heading 1</option>
        <option value={2}>Heading 2</option>
        <option value={3}>Heading 3</option>
      </select>
      <span className="separator" />
      <Tool label={`Bold (${shortcut('B')})`} active={state.bold} onClick={() => editor.chain().focus().toggleBold().run()}>
        <Bold size={18} />
      </Tool>
      <Tool label={`Italic (${shortcut('I')})`} active={state.italic} onClick={() => editor.chain().focus().toggleItalic().run()}>
        <Italic size={18} />
      </Tool>
      <Tool label={`Underline (${shortcut('U')})`} active={state.underline} onClick={() => editor.chain().focus().toggleUnderline().run()}>
        <Underline size={18} />
      </Tool>
      <span className="separator" />
      <Tool label="Bulleted list" active={state.bulletList} onClick={() => editor.chain().focus().toggleBulletList().run()}>
        <List size={18} />
      </Tool>
      <Tool label="Numbered list" active={state.orderedList} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
        <ListOrdered size={18} />
      </Tool>
    </div>
  );
}

function Tool(props: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      className="icon-button"
      title={props.label}
      aria-label={props.label}
      aria-pressed={props.active}
      disabled={props.disabled}
      onMouseDown={(event) => event.preventDefault()} // Keep the text selection.
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
}
