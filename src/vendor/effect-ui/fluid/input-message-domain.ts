/* @license Derived from Fluid Functionalism 200b4534. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { UiSchema } from '@effect/ui'
import { Schema } from 'effect'

/** Serializable attachment identity. Browser File capability belongs to the application. */
export const MessageFile = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  type: Schema.String,
  size: Schema.Natural,
  lastModified: Schema.Finite,
  previewUrl: Schema.optionalKey(Schema.String),
})
export interface MessageFile extends Schema.Schema.Type<typeof MessageFile> {}
export const QueuedMessage = Schema.Struct({
  id: Schema.String,
  text: Schema.String,
  files: Schema.Array(MessageFile),
})
export interface QueuedMessage extends Schema.Schema.Type<typeof QueuedMessage> {}
const BrowserFile = Schema.declare(
  (value): value is File => typeof File === 'function' && value instanceof File,
  { expected: 'browser File' },
)

/** Events express application ownership; nothing starts an upload or mutates the supplied draft. */
export const InputMessageEvents = UiSchema.TaggedEnum({
  ValueChanged: { value: Schema.String },
  FilesPicked: { files: Schema.Array(BrowserFile) },
  FilesRejected: { reason: Schema.Literals(['too-many-files', 'invalid-type']) },
  RemoveFileRequested: { id: Schema.String },
  Sent: {
    text: Schema.String,
    files: Schema.Array(MessageFile),
    queuedId: Schema.NullOr(Schema.String),
  },
  QueueRequested: { text: Schema.String, files: Schema.Array(MessageFile) },
  Stopped: {},
  EditQueuedRequested: { id: Schema.String },
  RemoveQueuedRequested: { id: Schema.String },
  MoveQueuedRequested: { id: Schema.String, direction: Schema.Literals([-1, 1]) },
  Focused: {},
  Blurred: {},
})
export const InputMessageProps = Schema.Struct({
  id: Schema.String,
  value: Schema.String,
  actionSlots: Schema.optionalKey(Schema.Boolean),
  files: Schema.optionalKey(Schema.Array(MessageFile)),
  queue: Schema.optionalKey(Schema.Array(QueuedMessage)),
  disabled: Schema.optionalKey(Schema.Boolean),
  status: Schema.optionalKey(Schema.Literals(['idle', 'streaming'])),
  supportsQueue: Schema.optionalKey(Schema.Boolean),
  supportsStop: Schema.optionalKey(Schema.Boolean),
  supportsFiles: Schema.optionalKey(Schema.Boolean),
  accept: Schema.optionalKey(Schema.Array(Schema.String)),
  multiple: Schema.optionalKey(Schema.Boolean),
  showQueue: Schema.optionalKey(Schema.Boolean),
  fileTrigger: Schema.optionalKey(Schema.Literals(['visible', 'focus-only'])),
  size: Schema.optionalKey(Schema.Literals(['compact', 'default'])),
  shape: Schema.optionalKey(Schema.Literals(['pill', 'rounded', 'sharp'])),
  placeholder: Schema.optionalKey(Schema.String),
  placeholderSuggestion: Schema.optionalKey(Schema.String),
  suggestions: Schema.optionalKey(Schema.Array(Schema.String)),
  textareaLabel: Schema.optionalKey(Schema.String),
  textareaDescribedBy: Schema.optionalKey(Schema.String),
  textareaClassName: Schema.optionalKey(Schema.String),
  sendLabel: Schema.optionalKey(Schema.String),
  minRows: Schema.optionalKey(Schema.Natural),
  className: Schema.optionalKey(Schema.String),
  liveMessage: Schema.optionalKey(Schema.String),
})
export interface InputMessageProps extends Schema.Schema.Type<typeof InputMessageProps> {}
export const inputMessageMode = (props: InputMessageProps) => {
  if (props.status !== 'streaming') return 'send'
  const canSend = props.value.trim().length > 0 || Boolean(props.files?.length)
  return canSend && props.supportsQueue ? 'queue' : props.supportsStop ? 'stop' : 'send'
}
