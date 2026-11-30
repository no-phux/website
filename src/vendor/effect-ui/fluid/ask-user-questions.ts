/* @license Derived from Fluid Functionalism 200b4534. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'
import { ObserveQuestionNavigation } from './ask-user-questions-navigation.js'
import { Button } from './button.js'
import { Input } from './input.js'
import { Textarea } from './textarea.js'
import { resolvePresentation } from './card-presentation.js'
import { fluidHoverClasses, ObserveFluidHover } from './fluid-hover-motion.js'
import { fontWeights } from './lib/font-weight.js'
import { cn } from './lib/utils.js'

export const AskUserQuestion = Schema.Struct({
  id: Schema.optionalKey(Schema.String),
  title: Schema.String,
  options: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        id: Schema.optionalKey(Schema.String),
        title: Schema.String,
        description: Schema.optionalKey(Schema.String),
      }),
    ),
  ),
  multiSelect: Schema.optionalKey(Schema.Boolean),
  allowOther: Schema.optionalKey(Schema.Boolean),
  otherPlaceholder: Schema.optionalKey(Schema.String),
  skippable: Schema.optionalKey(Schema.Boolean),
  nextLabel: Schema.optionalKey(Schema.String),
  chipPosition: Schema.optionalKey(Schema.Literals(['left', 'right'])),
  layout: Schema.optionalKey(Schema.Literals(['inline', 'stacked'])),
  freeText: Schema.optionalKey(Schema.Boolean),
  freeTextPlaceholder: Schema.optionalKey(Schema.String),
  freeTextMultiline: Schema.optionalKey(Schema.Boolean),
})
export type AskUserQuestion = typeof AskUserQuestion.Type
export const AskUserAnswer = Schema.Struct({
  questionId: Schema.String,
  selectedIds: Schema.Array(Schema.String),
  otherText: Schema.optionalKey(Schema.String),
  skipped: Schema.optionalKey(Schema.Boolean),
})
export type AskUserAnswer = typeof AskUserAnswer.Type
export const AskAnswers = Schema.Record(Schema.String, AskUserAnswer)
export type AskAnswers = typeof AskAnswers.Type
export const AskUserQuestionsProps = Schema.Struct({
  id: Schema.String,
  questions: Schema.Array(AskUserQuestion),
  currentIndex: Schema.optionalKey(Schema.Int),
  defaultCurrentIndex: Schema.optionalKey(Schema.Int),
  answers: Schema.optionalKey(AskAnswers),
  defaultAnswers: Schema.optionalKey(AskAnswers),
  advanceOnSelect: Schema.optionalKey(Schema.Boolean),
  validationError: Schema.optionalKey(Schema.String),
  className: Schema.optionalKey(Schema.String),
  shape: Schema.optionalKey(Schema.Literals(['sharp', 'rounded', 'pill'])),
  size: Schema.optionalKey(Schema.Literals(['default', 'compact'])),
})
export type AskUserQuestionsProps = typeof AskUserQuestionsProps.Type
export const AskUserQuestionsEvents = UiSchema.TaggedEnum({
  AnswersChanged: { answers: AskAnswers },
  CurrentIndexChanged: { index: Schema.Int },
  Completed: { answers: AskAnswers },
  Skipped: { questionId: Schema.String, index: Schema.Int },
})
const Message = UiSchema.TaggedEnum({
  Chosen: { value: Schema.String },
  Typed: { value: Schema.String },
  Advance: {},
  Back: {},
  Skip: {},
})
const Model = Schema.Struct({
  index: Schema.Int,
  answers: AskAnswers,
  visited: Schema.Boolean,
})
function current(props: AskUserQuestionsProps, model: typeof Model.Type) {
  const index = Math.max(0, Math.min(props.currentIndex ?? model.index, props.questions.length - 1))
  const question = props.questions[index]
  const id = question?.id ?? 'q-' + index
  const answers = props.answers ?? model.answers
  const answer = answers[id] ?? { questionId: id, selectedIds: [] }
  return { index, id, question, answers, answer }
}
const hasAnswer = (answer: AskUserAnswer) =>
  answer.selectedIds.length > 0 || (answer.otherText?.trim().length ?? 0) > 0

const arrow = <Msg>(h: Html.H<Msg>, direction: 'left' | 'right', className?: string) =>
  h.svg
    .attrs({
      width: '14',
      height: '14',
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.5',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
    })
    .class(className)
    .children(
      h.path.attr('d', direction === 'right' ? 'M5 12h14m-7-7 7 7-7 7' : 'M19 12H5m7 7-7-7 7-7'),
    )

/** Typed index and answer requests allow either local or caller-owned flow. */
export const AskUserQuestions = Html.component({
  name: 'Fluid.AskUserQuestions',
  props: AskUserQuestionsProps,
  model: Model,
  message: Message,
  events: AskUserQuestionsEvents,
  restore: false,
}).make({
  init: ({ props }) => ({
    index: props.defaultCurrentIndex ?? 0,
    answers: props.defaultAnswers ?? {},
    visited: false,
  }),
  update: ($, message) => {
    const { index, id, question, answers, answer } = current($.props, $.model)
    if (!question) return $.model
    const activateChoice = message._tag === 'Chosen'
    const skipped = message._tag === 'Skip'
    if (message._tag === 'Back' && index === 0) return $.model
    if (message._tag === 'Advance' && (!hasAnswer(answer) || $.props.validationError))
      return $.model
    if (skipped && question.skippable === false) return $.model
    const nextAnswer = activateChoice
      ? {
          ...answer,
          selectedIds: question.multiSelect
            ? answer.selectedIds.includes(message.value)
              ? answer.selectedIds.filter((value) => value !== message.value)
              : [...answer.selectedIds, message.value]
            : [message.value],
          skipped: false,
        }
      : message._tag === 'Typed'
        ? { ...answer, otherText: message.value, skipped: false }
        : skipped
          ? { ...answer, skipped: true }
          : undefined
    const nextAnswers = nextAnswer === undefined ? answers : { ...answers, [id]: nextAnswer }
    const advances =
      message._tag === 'Advance' ||
      skipped ||
      (activateChoice && $.props.advanceOnSelect === true && !question.multiSelect)
    const moves = advances || message._tag === 'Back'
    const nextIndex = message._tag === 'Back' ? index - 1 : advances ? index + 1 : index
    let transition = $.set({
      index:
        $.props.currentIndex === undefined && nextIndex < $.props.questions.length
          ? nextIndex
          : $.model.index,
      answers: $.props.answers === undefined ? nextAnswers : $.model.answers,
      visited: $.model.visited || moves,
    })
    if (nextAnswer !== undefined)
      transition = transition.emit(AskUserQuestionsEvents.AnswersChanged({ answers: nextAnswers }))
    if (skipped)
      transition = transition.emit(AskUserQuestionsEvents.Skipped({ questionId: id, index }))
    if (!moves) return transition
    return nextIndex >= $.props.questions.length
      ? transition.emit(AskUserQuestionsEvents.Completed({ answers: nextAnswers }))
      : transition.emit(AskUserQuestionsEvents.CurrentIndexChanged({ index: nextIndex }))
  },
  view: (h, model) => {
    const props = h.props
    const { index, id, question, answer } = current(props, model)
    if (!question) return h.div.id(props.id)
    const htmlId = props.id + '-' + id
    const { shape, size } = resolvePresentation({
      shape: props.shape ?? 'sharp',
      size: props.size ?? 'default',
    })
    const compact = size.variant === 'compact'
    const multi = question.multiSelect === true
    const left = question.chipPosition === 'left'
    const stacked = question.layout === 'stacked'
    const showSkip =
      question.skippable !== false && (props.questions.length > 1 || props.advanceOnSelect !== true)
    const showSubmit =
      props.advanceOnSelect !== true ||
      multi ||
      question.freeText ||
      Boolean(answer.otherText?.trim())
    const showFooter = index > 0 || showSkip || showSubmit
    const padding = compact ? 'px-3.5 sm:px-4' : 'px-4 sm:px-5'
    const draft = question.freeTextMultiline === false || !question.freeText ? Input : Textarea
    const options = question.options ?? []
    const chosen = options.findIndex((option, i) =>
      answer.selectedIds.includes(option.id ?? 'o-' + i),
    )
    const chip = (number: number, selected: boolean) =>
      h.span
        .attr('aria-hidden', 'true')
        .class(
          cn(
            'relative inline-flex shrink-0 items-center justify-center',
            compact ? 'size-6' : 'size-7',
          ),
        )
        .children(
          h.span
            .class(
              cn(
                'inline-flex items-center justify-center tabular-nums',
                size.type.micro,
                compact ? 'size-[18px]' : 'size-5',
                multi && shape.bg,
                multi && selected
                  ? 'bg-foreground text-background'
                  : multi
                    ? 'border border-border text-muted-foreground'
                    : selected
                      ? 'text-foreground'
                      : 'text-muted-foreground',
                !multi && !left && 'group-hover/question-option:opacity-0',
              ),
            )
            .children(String(number)),
          !multi &&
            !left &&
            h.span
              .class(
                cn(
                  'absolute inset-0 inline-flex scale-60 items-center justify-center bg-foreground text-background opacity-0 transition-[scale,opacity] duration-100 group-hover/question-option:scale-100 group-hover/question-option:opacity-100 motion-reduce:transition-none',
                  shape.bg,
                ),
              )
              .children(arrow(h, 'right')),
        )
    return h.section
      .id(props.id)
      .attr('aria-labelledby', htmlId + '-question')
      .class(
        cn(
          'relative w-full max-w-[520px] overflow-hidden border border-border bg-card',
          shape.container,
          props.className,
        ),
      )
      .on(
        'keydown',
        ({ key, ctrl, meta, composing }) =>
          !composing && key === 'Enter' && (ctrl || meta) ? Message.Advance() : undefined,
        { preventDefault: true },
      )
      .children(
        h.div
          .class(
            cn(
              'text-muted-foreground tabular-nums',
              padding,
              size.type.caption,
              compact ? 'pt-2.5 pb-1.5 sm:pt-3' : 'pt-3.5 pb-2 sm:pt-4',
            ),
          )
          .children(`Question ${index + 1} of ${props.questions.length}`),
        h.div
          .key(id)
          .class(cn('flex flex-col gap-2', padding, showFooter ? 'pb-1' : 'pb-2.5 sm:pb-3'))
          .onMount(ObserveQuestionNavigation({ restore: model.visited }))
          .children(
            h.h3
              .id(htmlId + '-question')
              .class(size.type.title)
              .style({ fontVariationSettings: fontWeights.semibold })
              .attr('aria-live', 'polite')
              .children(question.title),
            !question.freeText &&
              h.div
                .attrs({
                  role: multi ? 'group' : 'radiogroup',
                  'aria-labelledby': htmlId + '-question',
                  'data-fluid-hover-root': '',
                })
                .onMount(ObserveFluidHover({ reducedMotion: 'user', nearest: 'y' }))
                .class('relative -mx-3 flex flex-col gap-0.5')
                .children(
                  h.span
                    .attrs({ 'aria-hidden': 'true', 'data-slot': 'fluid-hover-highlight' })
                    .class(cn(fluidHoverClasses, shape.bg)),
                  options.map((option, optionIndex) => {
                    const value = option.id ?? 'o-' + optionIndex
                    const selected = answer.selectedIds.includes(value)
                    const content = h.span
                      .class(cn('min-w-0 flex-1', size.text, stacked && 'flex flex-col gap-0.5'))
                      .children(
                        h.span.class('inline-grid').children(
                          h.span
                            .attr('aria-hidden', 'true')
                            .class('invisible col-start-1 row-start-1')
                            .style({ fontVariationSettings: fontWeights.semibold })
                            .children(option.title),
                          h.span
                            .class('col-start-1 row-start-1 text-foreground')
                            .style({
                              fontVariationSettings: selected
                                ? fontWeights.semibold
                                : fontWeights.normal,
                            })
                            .children(option.title),
                        ),
                        option.description && !stacked && ' ',
                        option.description &&
                          h.span
                            .class(cn('text-muted-foreground', stacked && size.type.caption))
                            .children(option.description),
                      )
                    return h.button
                      .key(value)
                      .attrs({
                        type: 'button',
                        role: multi ? 'checkbox' : 'radio',
                        tabindex: String((chosen < 0 ? 0 : chosen) === optionIndex ? 0 : -1),
                        'aria-checked': String(selected),
                        'aria-label':
                          option.description === undefined
                            ? option.title
                            : option.title + ' ' + option.description,
                        'data-question-option': '',
                        'data-fluid-hover-index': value,
                      })
                      .class(
                        cn(
                          'group/question-option relative z-10 flex w-full cursor-pointer select-none text-left outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)]',
                          shape.item,
                          left ? 'gap-2 pr-3 pl-1.5' : 'gap-3 pr-1.5 pl-3',
                          stacked ? 'items-start' : 'items-center',
                          stacked
                            ? compact
                              ? 'min-h-12 py-1.5'
                              : 'min-h-14 py-2'
                            : compact
                              ? 'min-h-8 py-1'
                              : 'min-h-10 py-1.5',
                          selected && 'bg-active',
                        ),
                      )
                      .on('click', Message.Chosen({ value }))
                      .children(
                        left && chip(optionIndex + 1, selected),
                        content,
                        !left && chip(optionIndex + 1, selected),
                      )
                  }),
                  question.allowOther &&
                    h.div.class('relative flex items-center gap-3 pr-1.5 pl-3').children(
                      Input(h, {
                        id: htmlId + '-answer',
                        ariaLabel: 'Other answer',
                        placeholder: question.otherPlaceholder ?? 'Describe in your own words',
                        value: answer.otherText ?? '',
                        shape: shape.variant,
                        size: size.variant,
                        className: 'min-w-0 grow border-0 bg-transparent pl-0 shadow-none',
                        onUpdate: Message.Typed,
                      }),
                      chip(options.length + 1, Boolean(answer.otherText?.trim())),
                    ),
                ),
            question.freeText &&
              draft(h, {
                id: htmlId + '-answer',
                ariaLabel: question.title,
                placeholder: question.freeTextPlaceholder ?? 'Type your answer…',
                value: answer.otherText ?? '',
                shape: shape.variant,
                size: size.variant,
                className:
                  'mt-1 -mx-3 w-[calc(100%+24px)] border-0 bg-transparent py-2.5 shadow-none hover:bg-hover focus-visible:bg-card focus-visible:ring-border',
                invalid: Boolean(props.validationError),
                ...(props.validationError ? { describedBy: htmlId + '-error' } : {}),
                onUpdate: Message.Typed,
              }),
          ),
        Boolean(showFooter) &&
          h.div
            .class(
              cn(
                'flex items-center justify-between gap-2 px-2 pt-1 sm:px-2',
                compact ? 'pb-1.5' : 'pb-2',
              ),
            )
            .children(
              h.div.class('flex min-w-0 flex-1 items-center gap-2').children(
                index > 0 &&
                  Button(h, {
                    variant: 'ghost',
                    children: ['Back'],
                    leadingIcon: arrow(h, 'left', 'hidden sm:block'),
                    onPress: Message.Back(),
                    shape: shape.variant,
                    buttonSize: 'sm',
                  }),
                props.validationError &&
                  h.p
                    .id(htmlId + '-error')
                    .attr('role', 'alert')
                    .class(cn('min-w-0 px-2 text-destructive', size.type.caption))
                    .children(props.validationError),
              ),
              h.div.class('flex items-center gap-2').children(
                showSkip &&
                  Button(h, {
                    variant: 'ghost',
                    children: ['Skip'],
                    trailingIcon: arrow(h, 'right', 'hidden sm:block'),
                    onPress: Message.Skip(),
                    shape: shape.variant,
                    buttonSize: 'sm',
                  }),
                Boolean(showSubmit) &&
                  Button(h, {
                    disabled: !hasAnswer(answer) || Boolean(props.validationError),
                    children: [
                      question.nextLabel ??
                        (props.advanceOnSelect
                          ? index === props.questions.length - 1
                            ? 'Finish'
                            : 'Continue'
                          : index === props.questions.length - 1
                            ? 'Submit'
                            : 'Next'),
                      props.advanceOnSelect &&
                        h.kbd
                          .attrs({ 'aria-hidden': 'true' })
                          .class(
                            'ml-1.5 hidden rounded-sm bg-background/25 px-1 font-sans text-[10px] sm:inline-block',
                          )
                          .children('⌘↵'),
                    ],
                    onPress: Message.Advance(),
                    shape: shape.variant,
                    buttonSize: 'sm',
                  }),
              ),
            ),
      )
  },
})
