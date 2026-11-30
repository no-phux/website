/* @license Derived from Fluid Functionalism 200b4534. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { Context, Effect, Layer, Option } from 'effect'
import type { MessageFile } from './input-message-domain.js'

/** An explicit application scope owns capabilities; serializable composer props contain only ids. */
export class InputMessageFiles extends Context.Service<
  InputMessageFiles,
  {
    readonly retain: (files: ReadonlyArray<File>) => Effect.Effect<ReadonlyArray<MessageFile>>
    readonly file: (id: string) => Effect.Effect<Option.Option<File>>
    readonly release: (ids: ReadonlyArray<string>) => Effect.Effect<void>
  }
>()('FluidInputMessage/Files') {
  static readonly layer = Layer.effect(
    InputMessageFiles,
    Effect.acquireRelease(
      Effect.sync(() => {
        const files = new Map<string, File>()
        let sequence = 0
        return {
          service: InputMessageFiles.of({
            retain: (incoming) =>
              Effect.sync(() =>
                incoming.map((file) => {
                  const id = `attachment-${sequence++}`
                  files.set(id, file)
                  return {
                    id,
                    name: file.name,
                    type: file.type,
                    size: file.size,
                    lastModified: file.lastModified,
                  }
                }),
              ),
            file: (id) => Effect.sync(() => Option.fromUndefinedOr(files.get(id))),
            release: (ids) =>
              Effect.sync(() => {
                for (const id of ids) files.delete(id)
              }),
          }),
          dispose: () => files.clear(),
        }
      }),
      (owner) => Effect.sync(owner.dispose),
    ).pipe(Effect.map((owner) => owner.service)),
  )
}
