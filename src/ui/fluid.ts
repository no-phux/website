/**
 * Static Fluid components for Astro pages: each returns server-rendered HTML
 * that needs no JavaScript. Interactive pieces are islands owned by features.
 */
import type { Html } from "@effect/ui/html";
import { Badge, type BadgeProps } from "../vendor/effect-ui/fluid/badge.ts";
import { Button, LinkButton, type ButtonProps } from "../vendor/effect-ui/fluid/button.ts";
import { Input } from "../vendor/effect-ui/fluid/input.ts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../vendor/effect-ui/fluid/table.ts";
import { cn } from "../vendor/effect-ui/fluid/lib/utils.ts";
import { renderStatic } from "./render.ts";
import { githubIcon } from "./icons.ts";

type H = Html.H<never>;
type Variant = NonNullable<ButtonProps<never>["variant"]>;
type Size = NonNullable<ButtonProps<never>["buttonSize"]>;

export interface LinkAction {
  readonly href: string;
  readonly label: string;
  readonly variant?: Variant;
  readonly size?: Size;
  /** Opens in a new tab with `rel="noopener"`. */
  readonly external?: boolean;
  readonly ariaLabel?: string;
  /** A glyph after the label, hidden from the accessible name. */
  readonly trailing?: string;
  readonly className?: string;
  /** Extra attributes (`data-*` hooks the page scripts read). */
  readonly attrs?: Readonly<Record<string, string>>;
}

const glyph = (h: H, text: string) => h.span.attr("aria-hidden", "true").children(text);

function linkAction(h: H, action: LinkAction) {
  return LinkButton(h, {
    href: action.href,
    children: [action.label],
    variant: action.variant ?? "primary",
    buttonSize: action.size ?? "default",
    ...(action.trailing ? { trailingIcon: glyph(h, action.trailing) } : {}),
    ...(action.ariaLabel ? { ariaLabel: action.ariaLabel } : {}),
    ...(action.className ? { className: action.className } : {}),
  }).attrs({
    target: action.external ? "_blank" : undefined,
    rel: action.external ? "noopener" : undefined,
    ...action.attrs,
  });
}

/** A Fluid button that navigates: a real link before and without hydration. */
export function linkButton(action: LinkAction): Promise<string> {
  return renderStatic("FluidLinkButton", (h) => linkAction(h, action));
}

/** The GitHub source link: a tertiary Fluid button with the mark. */
export function githubButton(href: string): Promise<string> {
  return renderStatic("FluidGitHub", (h) =>
    LinkButton(h, {
      href,
      variant: "tertiary",
      leadingIcon: githubIcon(h),
      ariaLabel: "GitHub — phux source code",
      children: ["GitHub"],
      className: "github-badge",
    }).attrs({ target: "_blank", rel: "noopener noreferrer" }),
  );
}

/** A row of Fluid link buttons, primary first. */
export function linkButtons(actions: ReadonlyArray<LinkAction>, className = "flex flex-wrap items-center gap-3"): Promise<string> {
  return renderStatic("FluidLinkButtons", (h) => h.div.class(className).children(actions.map((action) => linkAction(h, action))));
}

export interface SubmitAction {
  readonly label: string;
  readonly variant?: Variant;
  readonly className?: string;
  readonly attrs?: Readonly<Record<string, string>>;
}

/** A Fluid submit button for a native form, which submits without JavaScript. */
export function submitButton(action: SubmitAction): Promise<string> {
  return renderStatic("FluidSubmit", (h) =>
    Button(h, {
      type: "submit",
      children: [action.label],
      variant: action.variant ?? "primary",
      ...(action.className ? { className: action.className } : {}),
    }).attrs({ ...action.attrs }),
  );
}

export interface FieldInput {
  readonly id: string;
  readonly name: string;
  readonly type: "email" | "text";
  readonly placeholder?: string;
  readonly ariaLabel?: string;
  readonly required?: boolean;
  readonly className?: string;
  readonly attrs?: Readonly<Record<string, string>>;
}

/** An uncontrolled Fluid text field for a native form. */
export function fieldInput(field: FieldInput): Promise<string> {
  return renderStatic("FluidInput", (h) =>
    Input(h, {
      id: field.id,
      name: field.name,
      value: "",
      type: field.type,
      required: field.required ?? false,
      ...(field.placeholder ? { placeholder: field.placeholder } : {}),
      ...(field.ariaLabel ? { ariaLabel: field.ariaLabel } : {}),
      ...(field.className ? { className: field.className } : {}),
    }).attrs({ ...field.attrs }),
  );
}

/** Passive Fluid badges, one per label. */
export function badges(labels: ReadonlyArray<string>, options: Omit<BadgeProps<never>, "children"> & { readonly listClass?: string } = {}): Promise<string> {
  const { listClass, ...badge } = options;
  return renderStatic("FluidBadges", (h) =>
    h.span.class(cn("flex flex-wrap gap-1.5", listClass)).children(labels.map((label) => Badge(h, { ...badge, children: [label] }))),
  );
}

/** One passive Fluid badge. */
export function badge(label: string, options: Omit<BadgeProps<never>, "children"> & { readonly ariaLabel?: string } = {}): Promise<string> {
  const { ariaLabel, ...rest } = options;
  return renderStatic("FluidBadge", (h) => Badge(h, { ...rest, children: [label] }).attr("aria-label", ariaLabel));
}

/** A table cell: text, or a link. */
export type Cell = string | { readonly text: string; readonly href: string; readonly external?: boolean };

export interface DataTable {
  /** Names the scrolling region for assistive technology. */
  readonly label: string;
  readonly columns: ReadonlyArray<string>;
  readonly rows: ReadonlyArray<ReadonlyArray<Cell>>;
  /** The first cell of each row heads it (`<th scope="row">`). */
  readonly rowHeaders?: boolean;
}

function cellContent(h: H, cell: Cell) {
  if (typeof cell === "string") return cell;
  return h.a
    .attrs({ href: cell.href, target: cell.external ? "_blank" : undefined, rel: cell.external ? "noopener" : undefined })
    .class("text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground")
    .children(cell.text);
}

/**
 * A Fluid table in a labelled, keyboard-scrollable region, so a wide table
 * scrolls inside its panel rather than widening the page.
 */
export function dataTable(table: DataTable): Promise<string> {
  return renderStatic("FluidTable", (h) =>
    h.div
      .attrs({ role: "region", tabindex: "0", "aria-label": table.label })
      .class("fluid-table-region overflow-x-auto rounded-xl bg-surface-3 shadow-surface-3")
      .children(
        Table(h, {
          className: "min-w-[32rem]",
          children: [
            TableHeader(h, {
              children: [TableRow(h, { keepRule: true, children: table.columns.map((column) => TableHead(h, { scope: "col", children: [column] })) })],
            }),
            TableBody(h, {
              children: table.rows.map((row, index) =>
                TableRow(h, {
                  index,
                  className: "last:*:border-transparent",
                  children: row.map((cell, column) =>
                    column === 0 && table.rowHeaders
                      ? TableHead(h, { scope: "row", className: "font-normal align-top", children: [cellContent(h, cell)] })
                      : TableCell(h, { className: "align-top", children: [cellContent(h, cell)] }),
                  ),
                }),
              ),
            }),
          ],
        }),
      ),
  );
}
