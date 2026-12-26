'use client';

import {
  createContext,
  useContext,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
  type Ref,
} from 'react';
import {
  AtSign,
  BarChart3,
  Bold,
  Check,
  FileText,
  ImagePlay,
  Italic,
  Paperclip,
  Plus,
  Send,
  Underline,
  X,
  PenTool,
} from 'lucide-react';
import { createSlatePlugin, type TComboboxInputElement, type TElement, type Value } from 'platejs';
import {
  Plate,
  PlateContent,
  PlateElement,
  createPlatePlugin,
  toPlatePlugin,
  type PlateElementProps,
  useEditorRef,
  useEditorSelection,
  usePlateEditor,
} from 'platejs/react';
import {
  BoldPlugin,
  ItalicPlugin,
  UnderlinePlugin,
} from '@platejs/basic-nodes/react';
import { MentionInputPlugin, MentionPlugin } from '@platejs/mention/react';
import { withTriggerCombobox, type TriggerComboboxPluginOptions } from '@platejs/combobox';
import { InlineCombobox, InlineComboboxContent, InlineComboboxEmpty, InlineComboboxInput, InlineComboboxItem } from '@/components/ui/inline-combobox';
import type { Id } from '~/apps/convex/src/_generated/dataModel';
import { Button } from '@/components/ui/button';
import {
  InputControl,
  InputControlAddon,
  InputControlButton,
  InputControlTextarea,
} from '@/components/ui/input-control-group';
import { Input } from '@/components/ui/input';
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import { Tooltip } from '@/components/ui/tooltip';
import {
  deserializeClubChannelMessageBody,
  canTriggerChannelCommand,
  createEmptyClubChannelMessageValue,
  serializeClubChannelMessageMarkdown,
  serializeClubChannelMessagePlainText,
  type ClubChannelMessageRichBody,
} from '@/components/chat/mention-serialize';
import {
  MentionElement,
  MentionInputElement,
  MentionablesProvider,
  type MentionableItem,
} from '@/components/ui/mention-node';
import { cn } from '@/lib/utils';
import { SchoolGifPicker } from './school-gif-picker';
import { extractChatGifLinks, isGifAttachment } from '~/apps/shared/chat/gifs';
import {
  MAX_CHANNEL_MESSAGE_ATTACHMENTS,
  MAX_CHAT_ATTACHMENT_BYTES,
  isWebPreviewableImage,
} from '~/apps/shared/chat/attachments';
import {
  MAX_CHANNEL_MESSAGE_MARKDOWN_CHARACTERS,
  MAX_CHANNEL_POLL_OPTION_LABEL_CHARACTERS,
  MAX_CHANNEL_POLL_QUESTION_CHARACTERS,
} from '~/apps/shared/chat/protocol';
import { AnimatedGif } from '@/components/media/animated-gif';
import { useMutation, useQuery } from '@/lib/convex-react';
import { useToast } from '@/hooks/use-toast';
import { api } from '~/apps/convex/src/_generated/api';
import { clubChannelHref } from '~/apps/shared/routes';
import { MAX_WHITEBOARD_TITLE_CHARACTERS } from '~/apps/shared/chat/whiteboard-limits';

export type ChannelMentionSuggestion = {
  token: string;
  label: string;
  searchNames?: string[];
  detail: string;
  avatarUrl?: string | null;
  kind: 'built-in' | 'tag' | 'person' | 'role' | 'unit';
};

type ExistingAttachmentId = Id<'clubChannelMessageAttachments'>;

/** An attachment already saved on the message being edited. */
type ExistingComposerAttachment = {
  _id: ExistingAttachmentId;
  fileName: string;
  mimeType?: string;
  fileUrl: string;
};

type DraftFile = { id: string; file: File; previewUrl: string | null };

type ChannelMessageComposerProps = {
  suggestionEntries: ChannelMentionSuggestion[];
  placeholder: string;
  submitLabel: string;
  isPending: boolean;
  initialBody?: string;
  initialBodyMarkdown?: string | null;
  initialBodyRich?: ClubChannelMessageRichBody | null;
  onSubmit: (args: {
    body: string;
    bodyMarkdown: string;
    bodyRich: ClubChannelMessageRichBody | null;
    files: File[];
    removedAttachmentIds: ExistingAttachmentId[];
    pollQuestion?: string;
    pollOptions?: Array<{ id: string; label: string }>;
  }) => void;
  canAttach?: boolean;
  /** Attachments already on the message; shown removable when editing. */
  existingAttachments?: ExistingComposerAttachment[];
  canCreatePoll?: boolean;
  onMentionIntent?: () => void;
  /** Lets the chat focus the editor, e.g. after choosing Reply. */
  handleRef?: Ref<ChannelMessageComposerHandle>;
  mode?: 'message' | 'edit';
  /** Comments use the same dock with a plain-text field and no media tools. */
  variant?: 'chat' | 'comment';
  maxCharacters?: number;
  onTypingActivity?: (hasText: boolean) => void;
  onCancel?: () => void;
  onEditLast?: () => void;
  replyTo?: { author: string; excerpt: string; onCancel: () => void };
  whiteboard?: { clubId: Id<'clubs'>; channelId: Id<'clubChannels'>; enabled: boolean };
};

const ComposerCommandContext = createContext<(() => void) | undefined>(undefined);
const COMPOSER_COMMANDS = [{ name: 'whiteboard', detail: 'Create or link a whiteboard' }];

function CommandInput(props: PlateElementProps<TComboboxInputElement>) {
  const [search, setSearch] = useState('');
  const onWhiteboard = useContext(ComposerCommandContext);
  return (
    <PlateElement {...props} as="span">
      <InlineCombobox value={search} setValue={setSearch} element={props.element} trigger="/">
        <InlineComboboxInput />
        <InlineComboboxContent className="my-2 max-h-60 w-56 rounded-xl border-0 bg-surface-3 p-1 shadow-surface-3">
          <InlineComboboxEmpty>No commands found.</InlineComboboxEmpty>
          {COMPOSER_COMMANDS.map((command) => (
            <InlineComboboxItem key={command.name} value={command.name} onClick={onWhiteboard}>
              <span><span className="block font-medium">/{command.name}</span><span className="block text-xs text-muted-foreground">{command.detail}</span></span>
            </InlineComboboxItem>
          ))}
        </InlineComboboxContent>
      </InlineCombobox>
      {props.children}
    </PlateElement>
  );
}

function WhiteboardLinkElement(props: PlateElementProps<TElement>) {
  const label = typeof props.element.value === 'string' ? props.element.value : 'Whiteboard';
  return (
    <PlateElement {...props} as="span" attributes={{ ...props.attributes, contentEditable: false }}
      className="mx-0.5 inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-sm font-medium text-primary-ink">
      <PenTool className="size-3.5" aria-hidden />{label}{props.children}
    </PlateElement>
  );
}

const WhiteboardLinkPlugin = createPlatePlugin({
  key: 'whiteboard_link',
  node: { isElement: true, isInline: true, isVoid: true },
}).withComponent(WhiteboardLinkElement);

export type ChannelMessageComposerHandle = {
  /**
   * Focuses the editor synchronously, so a call from a tap handler still
   * raises the iOS keyboard.
   */
  focus: () => void;
  clear: () => void;
};

const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
};

let draftFileSequence = 0;

/** Pasted screenshots all arrive named "image.png"; give each a distinct name. */
function nameForPastedFile(file: File) {
  if (file.name && !/^image\.[a-z]+$/i.test(file.name)) return file;
  const extension = IMAGE_EXTENSIONS[file.type] ?? 'png';
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  return new File(
    [file],
    `pasted-image-${stamp}-${++draftFileSequence}.${extension}`,
    {
      type: file.type,
      lastModified: file.lastModified,
    },
  );
}

type ComposerMark = 'bold' | 'italic' | 'underline';

function SelectionToolbar() {
  const selection = useEditorSelection();
  if (
    !selection ||
    (selection.anchor.offset === selection.focus.offset &&
      selection.anchor.path.join('.') === selection.focus.path.join('.'))
  )
    return null;
  return (
    <div
      role="toolbar"
      aria-label="Format selected text"
      className="absolute bottom-full left-2 z-10 mb-2 flex gap-1 rounded-xl bg-surface-3 p-1 shadow-surface-3"
    >
      <MarkToolButton icon={Bold} label="Bold" mark="bold" />
      <MarkToolButton icon={Italic} label="Italic" mark="italic" />
      <MarkToolButton icon={Underline} label="Underline" mark="underline" />
    </div>
  );
}

function MarkToolButton({
  icon: Icon,
  label,
  mark,
}: {
  icon: typeof Bold;
  label: string;
  mark: ComposerMark;
}) {
  const editor = useEditorRef();
  useEditorSelection();

  const marks = (editor.api.marks() ?? {}) as Partial<
    Record<ComposerMark, boolean>
  >;
  const active = !!marks[mark];

  return (
    <InputControlButton
      type="button"
      size="icon-sm"
      aria-label={label}
      className={cn(active && 'bg-accent text-accent-foreground')}
      onMouseDown={(event) => {
        event.preventDefault();
        const transform = (
          editor.tf as unknown as Record<string, { toggle?: () => void }>
        )[mark];
        transform?.toggle?.();
        requestAnimationFrame(() => editor.tf.focus());
      }}
    >
      <Icon data-icon="inline-start" />
    </InputControlButton>
  );
}

function ComposerAttachmentTile({
  name,
  previewUrl,
  mimeType,
  disabled,
  onRemove,
}: {
  name: string;
  previewUrl: string | null;
  mimeType?: string;
  disabled: boolean;
  onRemove: () => void;
}) {
  return (
    <li
      className={cn(
        'group/tile relative overflow-hidden rounded-xl border bg-muted',
        previewUrl ? 'size-20' : 'flex h-20 w-40 items-center gap-2 px-2.5',
      )}
    >
      {previewUrl && isGifAttachment({ fileName: name, mimeType }) ? (
        <AnimatedGif src={previewUrl} name={name} thumbnail maxHeight={80} />
      ) : previewUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={previewUrl} alt={name} className="size-full object-cover" />
      ) : (
        <>
          <FileText
            className="size-5 shrink-0 text-muted-foreground"
            aria-hidden
          />
          <span className="min-w-0 truncate pr-5 text-xs" title={name}>
            {name}
          </span>
        </>
      )}
      <button
        type="button"
        aria-label={`Remove ${name}`}
        disabled={disabled}
        onClick={onRemove}
        className={cn(
          'absolute right-1 top-1 flex size-6 items-center justify-center rounded-full',
          'bg-background/90 text-foreground shadow ring-1 ring-border backdrop-blur',
          'transition hover:bg-destructive hover:text-destructive-foreground focus-visible:outline-2',
          'disabled:pointer-events-none disabled:opacity-50',
          // Touch screens have no hover, so the button stays visible there.
          'pointer-fine:opacity-0 pointer-fine:group-hover/tile:opacity-100 pointer-fine:focus-visible:opacity-100',
        )}
      >
        <X className="size-3.5" />
      </button>
    </li>
  );
}

export function ChannelMessageComposer({
  suggestionEntries,
  placeholder,
  submitLabel,
  isPending,
  initialBody = '',
  initialBodyMarkdown,
  initialBodyRich,
  onSubmit,
  canAttach: allowAttachments = true,
  existingAttachments,
  canCreatePoll: allowPolls = false,
  onMentionIntent,
  handleRef,
  mode = 'message',
  variant = 'chat',
  maxCharacters = MAX_CHANNEL_MESSAGE_MARKDOWN_CHARACTERS,
  onCancel,
  onTypingActivity,
  onEditLast,
  replyTo,
  whiteboard,
}: ChannelMessageComposerProps) {
  const isComment = variant === 'comment';
  const [boardPickerOpen, setBoardPickerOpen] = useState(false);
  const [boardName, setBoardName] = useState('');
  const [creatingBoard, setCreatingBoard] = useState(false);
  const [activeSince] = useState(() => Date.now() - 60_000);
  const boards = useQuery(api.clubs.whiteboards.listForChannel,
    boardPickerOpen && whiteboard?.enabled ? { channelId: whiteboard.channelId, activeSince } : 'skip');
  const createBoard = useMutation(api.clubs.whiteboards.create);
  const { toast } = useToast();
  const canAttach = !isComment && allowAttachments;
  const canCreatePoll = !isComment && allowPolls;
  const initialValue = useMemo(
    () =>
      initialBodyRich ??
      deserializeClubChannelMessageBody(
        initialBodyMarkdown?.trim() || initialBody,
      ),
    [initialBody, initialBodyMarkdown, initialBodyRich],
  );
  const commandEnabled = useRef(false);
  commandEnabled.current = !!whiteboard?.enabled && mode !== 'edit' && !isComment;
  const commandPlugin = useMemo(() => toPlatePlugin(createSlatePlugin<'composer_command', TriggerComboboxPluginOptions>({
    key: 'composer_command',
    options: {
      trigger: '/',
      triggerPreviousCharPattern: /^$/,
      triggerQuery: (editor) => canTriggerChannelCommand(commandEnabled.current, editor.api.string([])),
      createComboboxInput: () => ({ type: 'composer_command_input', children: [{ text: '' }] }),
    },
  }).overrideEditor(withTriggerCombobox)).configure({
    plugins: [createPlatePlugin({ key: 'composer_command_input', node: { isElement: true, isInline: true, isVoid: true } }).withComponent(CommandInput)],
  }), []);
  const editor = usePlateEditor(
    {
      plugins: [
        BoldPlugin,
        ItalicPlugin,
        UnderlinePlugin,
        commandPlugin,
        WhiteboardLinkPlugin,
        // A space after a picked mention, so the next word never runs into it.
        MentionPlugin.configure({
          options: { insertSpaceAfterMention: true },
        }).withComponent(MentionElement),
        MentionInputPlugin.withComponent(MentionInputElement),
      ],
      value: initialValue,
    },
    [],
  );
  const isMarkdownSource =
    !isComment && !initialBodyRich && !!initialBodyMarkdown?.trim();
  const insertBoardLink = (boardId: Id<'clubWhiteboards'>, title: string) => {
    if (!whiteboard) return;
    const url = new URL(clubChannelHref(whiteboard.clubId, whiteboard.channelId, { whiteboardId: boardId }), window.location.origin).href;
    if (!editor.selection) editor.tf.select(editor.api.end([]));
    editor.tf.focus();
    editor.tf.insertNodes({ type: 'whiteboard_link', value: title, url, children: [{ text: '' }] });
    editor.tf.move({ unit: 'offset' });
    editor.tf.insertText(' ');
    setBoardPickerOpen(false);
    setBoardName('');
  };
  const createNamedBoard = async () => {
    if (!whiteboard || !boardName.trim() || creatingBoard) return;
    setCreatingBoard(true);
    try {
      const title = Array.from(boardName.replace(/\s+/g, ' ').trim()).slice(0, MAX_WHITEBOARD_TITLE_CHARACTERS).join('').trim();
      const boardId = await createBoard({ channelId: whiteboard.channelId, title });
      insertBoardLink(boardId, title);
    } catch (error) {
      const detail = (error as { data?: unknown }).data;
      toast({ title: 'Could not create whiteboard', description: typeof detail === 'string' ? detail : undefined, variant: 'destructive' });
    } finally {
      setCreatingBoard(false);
    }
  };
  const isSourceInput = isComment || isMarkdownSource;
  const markdownSourceRef = useRef<HTMLTextAreaElement>(null);
  // Plain focus: asking Plate to move the caret first defers the DOM focus
  // to a timer, which iOS no longer treats as part of the tap.
  useEffect(() => {
    if (mode !== 'edit') return;
    if (isSourceInput) {
      const input = markdownSourceRef.current;
      input?.focus();
      input?.setSelectionRange(input.value.length, input.value.length);
    } else {
      editor.tf.select(editor.api.end([]));
      editor.tf.focus();
    }
  }, [editor, isSourceInput, mode]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [drafts, setDrafts] = useState<DraftFile[]>([]);
  const [removedIds, setRemovedIds] = useState<ExistingAttachmentId[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const draftsRef = useRef<DraftFile[]>([]);
  draftsRef.current = drafts;
  const keptExisting = (existingAttachments ?? []).filter(
    (a) => !removedIds.includes(a._id),
  );
  const files = useMemo(() => drafts.map((draft) => draft.file), [drafts]);
  const attachmentCount = keptExisting.length + drafts.length;
  useEffect(
    () => () => {
      for (const draft of draftsRef.current) {
        if (draft.previewUrl) URL.revokeObjectURL(draft.previewUrl);
      }
    },
    [],
  );

  const addFiles = (incoming: File[]) => {
    if (!canAttach || isPending || incoming.length === 0) return;
    const oversized = incoming.find((file) => file.size > MAX_CHAT_ATTACHMENT_BYTES);
    if (oversized) {
      setAttachmentError(`${oversized.name} is larger than 10 MB.`);
      return;
    }
    const room = MAX_CHANNEL_MESSAGE_ATTACHMENTS - attachmentCount;
    if (room <= 0) {
      setAttachmentError('You can attach up to 5 files.');
      return;
    }
    setAttachmentError(
      incoming.length > room
        ? `Only ${room} more ${room === 1 ? 'file fits' : 'files fit'} (5 max).`
        : null,
    );
    const accepted = incoming.slice(0, room).map((file): DraftFile => ({
      id: `draft-${++draftFileSequence}`,
      file,
      previewUrl: isWebPreviewableImage(file.type, file.name)
        ? URL.createObjectURL(file)
        : null,
    }));
    setDrafts((current) => [...current, ...accepted]);
  };

  const removeDraft = (id: string) => {
    setAttachmentError(null);
    const target = draftsRef.current.find((draft) => draft.id === id);
    if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
    setDrafts((current) => current.filter((draft) => draft.id !== id));
  };

  const handlePaste = (event: ClipboardEvent<HTMLElement>) => {
    if (!canAttach) return;
    const pasted = Array.from(event.clipboardData?.files ?? []).filter((file) =>
      file.type.startsWith('image/'),
    );
    // Copying from a page can carry an image and its text together; only an
    // image with no text is treated as an attachment paste.
    if (pasted.length === 0 || event.clipboardData.getData('text/plain'))
      return;
    event.preventDefault();
    addFiles(pasted.map(nameForPastedFile));
  };

  const handleDragOver = (event: DragEvent<HTMLElement>) => {
    if (!canAttach || !event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    setDragActive(true);
  };

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    setDragActive(false);
    if (!canAttach || event.dataTransfer.files.length === 0) return;
    event.preventDefault();
    addFiles(Array.from(event.dataTransfer.files));
  };
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [plainText, setPlainText] = useState(() =>
    serializeClubChannelMessagePlainText(initialValue),
  );
  const [richValue, setRichValue] = useState<Value>(initialValue);
  const [pollOpen, setPollOpen] = useState(false);
  const [pollBuilderOpen, setPollBuilderOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [gifPickerOpen, setGifPickerOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [markdownSource, setMarkdownSource] = useState(
    initialBodyMarkdown ?? '',
  );
  useImperativeHandle(
    handleRef,
    () => ({
      focus: () => {
        if (isSourceInput) markdownSourceRef.current?.focus();
        else editor.tf.focus();
      },
      clear: () => {
        // Retain the DOM contenteditable (and the iOS keyboard) while replacing
        // its value. reset() restores initialValue, which is wrong for edits.
        const empty = createEmptyClubChannelMessageValue();
        editor.tf.setValue(empty);
        editor.tf.select(editor.api.end([]));
        if (isSourceInput) markdownSourceRef.current?.focus();
        else editor.tf.focus();
        setRichValue(empty);
        setPlainText('');
        onTypingActivity?.(false);
        setMarkdownSource('');
        for (const draft of draftsRef.current) {
          if (draft.previewUrl) URL.revokeObjectURL(draft.previewUrl);
        }
        setDrafts([]);
        setRemovedIds([]);
        setPollOpen(false);
        setPollBuilderOpen(false);
        setPollQuestion('');
        setPollOptions(['', '']);
        setAttachmentError(null);
        setToolsOpen(false);
        setBoardPickerOpen(false);
        setBoardName('');
      },
    }),
    [editor, isSourceInput, onTypingActivity],
  );

  const mentionables = useMemo<MentionableItem[]>(
    () =>
      suggestionEntries.map((entry) => ({
        key: entry.token,
        // The key stays the stable token that the backend resolves. Person
        // mentions render and serialize with a readable name instead.
        text: entry.kind === 'person' ? entry.label : entry.token,
        label: entry.label,
        detail: entry.detail,
        avatarUrl: entry.avatarUrl,
        kind: entry.kind,
        keywords: [
          entry.label,
          entry.detail,
          ...(entry.searchNames ?? []),
        ].filter(Boolean),
      })),
    [suggestionEntries],
  );
  const normalizedPollOptions = pollOptions
    .map((label, index) => ({ id: `option-${index + 1}`, label: label.trim() }))
    .filter((option) => option.label);
  const hasPoll =
    pollOpen && pollQuestion.trim() && normalizedPollOptions.length >= 2;
  const currentBody = isMarkdownSource ? markdownSource : plainText;
  const canSend =
    !isPending &&
    currentBody.length <= maxCharacters &&
    (currentBody.trim().length > 0 || attachmentCount > 0 || !!hasPoll);
  const pendingLabel =
    mode === 'edit'
      ? 'Saving changes'
      : isComment
        ? 'Posting comment'
        : 'Sending message';
  const hasComposerTools =
    !isComment &&
    mode !== 'edit' &&
    (canAttach || canCreatePoll || !isMarkdownSource);

  const handleSubmit = () => {
    if (!canSend) return;

    onSubmit({
      body: currentBody,
      bodyMarkdown: isComment
        ? ''
        : isMarkdownSource
          ? markdownSource.trim()
          : serializeClubChannelMessageMarkdown(richValue),
      bodyRich:
        plainText.trim() && !isSourceInput
          ? (richValue as unknown as ClubChannelMessageRichBody)
          : null,
      files,
      removedAttachmentIds: removedIds,
      pollQuestion: hasPoll ? pollQuestion.trim() : undefined,
      pollOptions: hasPoll ? normalizedPollOptions : undefined,
    });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape' && (replyTo || onCancel)) {
      event.preventDefault();
      event.stopPropagation();
      (replyTo?.onCancel ?? onCancel)?.();
      return;
    }
    if (event.key === 'ArrowUp' && !currentBody.trim() && onEditLast) {
      event.preventDefault();
      onEditLast();
      return;
    }
    if (event.key === '@') onMentionIntent?.();
    if (event.key === 'Enter') {
      if (event.metaKey || event.ctrlKey) {
        event.preventDefault();
        editor.tf.insertBreak();
      } else if (!event.shiftKey) {
        event.preventDefault();
        handleSubmit();
      }
    }
  };

  const handleMarkdownSourceKeyDown = (
    event: KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape' && onCancel) {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    }
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.metaKey &&
      !event.ctrlKey
    ) {
      event.preventDefault();
      handleSubmit();
    }
  };

  return (
    <Plate
      editor={editor}
      onValueChange={({ value }) => {
        const nextValue = value as Value;
        setRichValue(nextValue);
        const text = serializeClubChannelMessagePlainText(nextValue);
        setPlainText(text);
        onTypingActivity?.(!!text.trim());
      }}
    >
      <div className="relative">
        <ComposerCommandContext.Provider value={() => setBoardPickerOpen(true)}>
        <MentionablesProvider items={mentionables}>
          <div
            className={cn(
              'relative flex flex-col gap-2 rounded-lg',
              dragActive &&
                'ring-2 ring-primary/60 ring-offset-2 ring-offset-background',
            )}
            onFocusCapture={onMentionIntent}
            onPasteCapture={handlePaste}
            onDragOver={handleDragOver}
            onDragLeave={(event) => {
              if (
                !event.currentTarget.contains(
                  event.relatedTarget as Node | null,
                )
              ) {
                setDragActive(false);
              }
            }}
            onDrop={handleDrop}
          >
            {!isSourceInput ? <SelectionToolbar /> : null}
            {replyTo ? (
              <div className="flex min-w-0 items-center gap-2 rounded-t-lg bg-muted/60 px-2 py-1 text-xs text-muted-foreground">
                <span className="min-w-0 truncate">
                  Replying to{' '}
                  <span className="font-medium text-foreground">
                    {replyTo.author}
                  </span>
                  {replyTo.excerpt ? ` · ${replyTo.excerpt}` : ''}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-compact"
                  aria-label="Cancel reply"
                  onClick={replyTo.onCancel}
                >
                  <X />
                </Button>
              </div>
            ) : null}
            {attachmentCount > 0 ? (
              <ul
                aria-label={`${attachmentCount} ${attachmentCount === 1 ? 'attachment' : 'attachments'}`}
                className="flex flex-wrap gap-2 px-0.5"
              >
                {keptExisting.map((attachment) => (
                  <ComposerAttachmentTile
                    key={attachment._id}
                    name={attachment.fileName}
                    mimeType={attachment.mimeType}
                    previewUrl={
                      isWebPreviewableImage(
                        attachment.mimeType,
                        attachment.fileName,
                      )
                        ? attachment.fileUrl
                        : null
                    }
                    disabled={isPending}
                    onRemove={() => {
                      setAttachmentError(null);
                      setRemovedIds((current) => [...current, attachment._id]);
                    }}
                  />
                ))}
                {drafts.map((draft) => (
                  <ComposerAttachmentTile
                    key={draft.id}
                    name={draft.file.name}
                    mimeType={draft.file.type}
                    previewUrl={draft.previewUrl}
                    disabled={isPending}
                    onRemove={() => removeDraft(draft.id)}
                  />
                ))}
              </ul>
            ) : null}

            {attachmentError ? (
              <p role="alert" className="px-1 text-sm text-destructive">
                {attachmentError}
              </p>
            ) : null}

            {pollOpen ? (
              <div className="flex items-center gap-2 px-2 text-xs text-muted-foreground">
                <BarChart3 className="size-3.5" />
                <span className="min-w-0 truncate">
                  {pollQuestion || 'New poll'}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setPollBuilderOpen(true)}
                >
                  Edit poll
                </Button>
              </div>
            ) : null}
            <Popover open={pollBuilderOpen} onOpenChange={setPollBuilderOpen}>
              <PopoverAnchor className="absolute bottom-0 left-0 size-px" />
              <PopoverContent
                side="top"
                align="start"
                className="w-96 max-w-[calc(100vw-2rem)] p-3"
              >
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-muted-foreground">
                      Poll
                    </span>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Remove poll"
                      onClick={() => {
                        setPollOpen(false);
                        setPollBuilderOpen(false);
                      }}
                    >
                      <X data-icon="inline-start" />
                    </Button>
                  </div>
                  <Input
                    value={pollQuestion}
                    maxLength={MAX_CHANNEL_POLL_QUESTION_CHARACTERS}
                    onChange={(event) => setPollQuestion(event.target.value)}
                    aria-label="Poll question"
                    placeholder="Poll question"
                  />
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {pollOptions.map((option, index) => (
                      <Input
                        key={index}
                        value={option}
                        maxLength={MAX_CHANNEL_POLL_OPTION_LABEL_CHARACTERS}
                        onChange={(event) =>
                          setPollOptions((current) =>
                            current.map((entry, entryIndex) =>
                              entryIndex === index ? event.target.value : entry,
                            ),
                          )
                        }
                        aria-label={`Poll option ${index + 1}`}
                        placeholder={`Option ${index + 1}`}
                      />
                    ))}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    leadingIcon={Plus}
                    className="self-start"
                    onClick={() =>
                      setPollOptions((current) => [...current, ''])
                    }
                    disabled={pollOptions.length >= 6}
                  >
                    Add option
                  </Button>
                </div>
              </PopoverContent>
            </Popover>

            {boardPickerOpen ? (
              <div className="rounded-xl bg-surface-3 p-3 shadow-surface-3" aria-label="Choose a whiteboard">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium">Add a whiteboard</p>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label="Close whiteboard menu" onClick={() => setBoardPickerOpen(false)}><X /></Button>
                </div>
                {!whiteboard?.enabled || boards === null ? (
                  <p className="text-sm text-muted-foreground">Whiteboards are unavailable in this channel.</p>
                ) : boards === undefined ? <p className="text-sm text-muted-foreground">Loading whiteboards…</p> : (
                  <>
                    <div className="mt-2 flex gap-2">
                      <Input aria-label="New whiteboard name" placeholder="New whiteboard name" value={boardName} maxLength={MAX_WHITEBOARD_TITLE_CHARACTERS} onChange={(event) => setBoardName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void createNamedBoard(); } }} />
                      <Button type="button" size="sm" disabled={!boardName.trim() || creatingBoard || boards.boards.length >= boards.activeLimit} onClick={() => void createNamedBoard()}>New whiteboard</Button>
                    </div>
                    {boards.boards.length ? <div className="mt-2" aria-label="Existing whiteboards">{boards.boards.map((board) => (
                      <Button key={board._id} type="button" variant="ghost" size="sm" className="w-full justify-start" onMouseDown={(event) => event.preventDefault()} onClick={() => insertBoardLink(board._id, board.title)}>{board.title}</Button>
                    ))}</div> : <p className="mt-2 text-sm text-muted-foreground">No existing whiteboards.</p>}
                  </>
                )}
              </div>
            ) : null}
            <InputControl
              className={cn(
                'h-auto min-h-10 overflow-hidden',
                // In a channel the fill alone marks the composer; an outline
                // here was the highest-contrast edge on the screen.
                !isComment &&
                  'border-transparent bg-muted shadow-none dark:bg-muted',
              )}
            >
              {isSourceInput ? (
                <InputControlTextarea
                  ref={markdownSourceRef}
                  aria-label={isComment ? 'Comment' : 'Markdown message source'}
                  value={isComment ? plainText : markdownSource}
                  readOnly={isComment && isPending}
                  rows={isComment ? 1 : undefined}
                  maxLength={maxCharacters}
                  onChange={(event) => {
                    if (isComment) setPlainText(event.target.value);
                    else setMarkdownSource(event.target.value);
                    onTypingActivity?.(!!event.target.value.trim());
                  }}
                  onKeyDown={handleMarkdownSourceKeyDown}
                  placeholder={placeholder}
                  spellCheck
                  autoCapitalize="sentences"
                  autoCorrect="on"
                  inputMode="text"
                  enterKeyHint="send"
                  className={cn(
                    'max-h-40 min-h-10 resize-none py-2.5',
                    'text-sm pointer-coarse:text-base leading-5',
                    isMarkdownSource && 'font-mono',
                  )}
                />
              ) : (
                <PlateContent
                  data-slot="input-group-control"
                  placeholder={placeholder}
                  onKeyDown={handleKeyDown}
                  onBlur={() => onTypingActivity?.(false)}
                  spellCheck
                  autoCapitalize="sentences"
                  autoCorrect="on"
                  inputMode="text"
                  enterKeyHint="send"
                  className={cn(
                    'max-h-40 min-h-10 min-w-0 flex-1 overflow-y-auto',
                    'py-2 pl-1 pr-2 text-sm pointer-coarse:text-base leading-5 outline-none',
                    '[&_[data-slate-placeholder=true]]:top-2 [&_[data-slate-placeholder=true]]:max-w-full [&_[data-slate-placeholder=true]]:overflow-hidden [&_[data-slate-placeholder=true]]:text-ellipsis [&_[data-slate-placeholder=true]]:whitespace-nowrap',
                    '[&_[data-slate-placeholder=true]]:text-muted-foreground',
                  )}
                />
              )}

              {hasComposerTools ? (
                <InputControlAddon
                  align="inline-start"
                  className="self-end p-1 pl-2 pr-0"
                >
                  <Popover open={toolsOpen} onOpenChange={setToolsOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        aria-label="Message tools"
                        aria-expanded={toolsOpen}
                      >
                        <Plus data-icon="inline-start" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent
                      side="top"
                      align="start"
                      className="w-auto p-1"
                    >
                      <div className="flex flex-wrap items-center gap-0.5">
                        {canAttach ? (
                          <InputControlButton
                            type="button"
                            size="icon-sm"
                            aria-label="Attach files"
                            disabled={attachmentCount >= MAX_CHANNEL_MESSAGE_ATTACHMENTS}
                            onClick={() => {
                              setToolsOpen(false);
                              fileInputRef.current?.click();
                            }}
                          >
                            <Paperclip data-icon="inline-start" />
                          </InputControlButton>
                        ) : null}
                        {canCreatePoll ? (
                          <InputControlButton
                            type="button"
                            size="icon-sm"
                            aria-label={
                              pollOpen ? 'Remove poll' : 'Create a poll'
                            }
                            className={cn(
                              pollOpen && 'bg-accent text-accent-foreground',
                            )}
                            onClick={() => {
                              setPollOpen(true);
                              setPollBuilderOpen(true);
                              setToolsOpen(false);
                            }}
                          >
                            <BarChart3 data-icon="inline-start" />
                          </InputControlButton>
                        ) : null}
                        {canAttach ? (
                          <InputControlButton
                            type="button"
                            size="icon-sm"
                            aria-label="Choose a GIF"
                            disabled={
                              isPending ||
                              extractChatGifLinks(currentBody).length >= 5
                            }
                            onClick={() => {
                              setToolsOpen(false);
                              setGifPickerOpen(true);
                            }}
                          >
                            <ImagePlay data-icon="inline-start" />
                          </InputControlButton>
                        ) : null}
                        {!isMarkdownSource && (canAttach || canCreatePoll) ? (
                          <Separator
                            orientation="vertical"
                            className="mx-0.5 h-4"
                          />
                        ) : null}
                        {!isMarkdownSource ? (
                          <>
                            <InputControlButton
                              type="button"
                              size="icon-sm"
                              aria-label="Mention someone"
                              onMouseDown={(event) => {
                                event.preventDefault();
                                onMentionIntent?.();
                                editor.tf.insertText('@');
                                setToolsOpen(false);
                                requestAnimationFrame(() => editor.tf.focus());
                              }}
                            >
                              <AtSign data-icon="inline-start" />
                            </InputControlButton>
                          </>
                        ) : null}
                      </div>
                    </PopoverContent>
                  </Popover>
                </InputControlAddon>
              ) : null}

              <InputControlAddon
                align="inline-end"
                className="self-end p-1 pl-0 pr-2"
              >
                <Tooltip content={isPending ? `${pendingLabel}…` : submitLabel}>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant={canSend ? 'primary' : 'ghost'}
                    className="shrink-0"
                    aria-label={isPending ? pendingLabel : submitLabel}
                    disabled={!canSend}
                    loading={isPending}
                    onClick={handleSubmit}
                  >
                    {mode === 'edit' ? <Check /> : <Send />}
                  </Button>
                </Tooltip>
              </InputControlAddon>
            </InputControl>
            {mode === 'edit' ? (
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <Button variant="ghost" size="sm" onClick={onCancel}>
                  Esc to cancel
                </Button>
                <span>·</span>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={!canSend}
                  onClick={handleSubmit}
                >
                  Enter to save
                </Button>
              </div>
            ) : null}
          </div>
        </MentionablesProvider>
        </ComposerCommandContext.Provider>

        {canAttach ? (
          <SchoolGifPicker
            open={gifPickerOpen}
            onOpenChange={setGifPickerOpen}
            onSelect={(gif) => {
              if (isMarkdownSource) {
                setMarkdownSource(
                  (current) =>
                    `${current.trimEnd()}${current.trim() ? '\n' : ''}${gif.url}`,
                );
              } else {
                editor.tf.select(editor.api.end([]));
                if (plainText.trim()) editor.tf.insertBreak();
                editor.tf.insertText(gif.url);
              }
              setGifPickerOpen(false);
            }}
          />
        ) : null}
        {canAttach ? (
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(event) => {
              addFiles(Array.from(event.target.files ?? []));
              event.currentTarget.value = '';
            }}
          />
        ) : null}
      </div>
    </Plate>
  );
}
