import * as Dialog from "@radix-ui/react-dialog";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import {
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  TriangleAlert,
} from "lucide-react";
import { useId, type ReactNode, type ComponentProps } from "react";
import { Link } from "react-router-dom";
import { Button } from "./button";
export { Button };
export function Brand() {
  return (
    <Link className="brand" to="/" aria-label="GymOS home">
      <img src="/mark.svg" width="36" height="36" alt="" />
      GymOS
    </Link>
  );
}
export function Input(props: ComponentProps<"input">) {
  return <input className="field" {...props} />;
}
export function SearchBar(props: ComponentProps<"input">) {
  return (
    <label className="flex items-center gap-2">
      <Search />
      <Input type="search" aria-label="Search" {...props} />
    </label>
  );
}
export function Filter({
  label,
  values,
  ...props
}: { label: string; values: string[] } & ComponentProps<"select">) {
  return (
    <select aria-label={label} className="field" {...props}>
      {values.map((v) => (
        <option key={v}>{v}</option>
      ))}
    </select>
  );
}
export function Form({ children, ...props }: ComponentProps<"form">) {
  return (
    <form noValidate className="grid gap-4" {...props}>
      {children}
    </form>
  );
}
export function Menu({
  trigger,
  items,
}: {
  trigger: ReactNode;
  items: Record<string, string>;
}) {
  return (
    <Dropdown.Root>
      <Dropdown.Trigger asChild>{trigger}</Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content align="end" sideOffset={6} className="popup card">
          {Object.entries(items).map(([label, path]) => (
            <Dropdown.Item key={path} asChild>
              <Link to={path}>{label}</Link>
            </Dropdown.Item>
          ))}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}
export function Modal({
  trigger,
  title,
  children,
  drawer = false,
}: {
  trigger: ReactNode;
  title: string;
  children: ReactNode;
  drawer?: boolean;
}) {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          aria-describedby={undefined}
          className={drawer ? "panel drawer" : "panel"}
        >
          <div className="flex justify-between items-center mb-4">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close asChild>
              <Button size="icon" variant="ghost" aria-label="Close">
                <X />
              </Button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Confirm({
  trigger,
  title,
  message,
  onConfirm,
}: {
  trigger: ReactNode;
  title: string;
  message: string;
  onConfirm: () => void;
}) {
  return (
    <Modal trigger={trigger} title={title}>
      <p>{message}</p>
      <div className="flex gap-2 mt-4">
        <Dialog.Close asChild>
          <Button variant="outline">Cancel</Button>
        </Dialog.Close>
        <Dialog.Close asChild>
          <Button variant="danger" onClick={onConfirm}>
            Confirm
          </Button>
        </Dialog.Close>
      </div>
    </Modal>
  );
}
export function Toast({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="toast">
      {children}
    </div>
  );
}
export function Loading() {
  return (
    <div role="status" className="skeleton animate-pulse">
      <span>Loading…</span>
    </div>
  );
}
export function Empty({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="card p-8 text-center">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
export function ErrorState() {
  return (
    <div role="alert" className="p-8">
      <TriangleAlert />
      This page could not load. <a href="/">Return home</a>
    </div>
  );
}
export function Table({
  caption,
  columns,
  rows,
}: {
  caption: string;
  columns: string[];
  rows: ReactNode[][];
}) {
  const id = useId();
  return (
    <div className="table-wrap">
      <table>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={id + i}>
              {row.map((v, j) => (
                <td key={columns[j]} data-label={columns[j]}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Pagination({
  page,
  totalPages,
  change,
}: {
  page: number;
  totalPages: number;
  change: (p: number) => void;
}) {
  return (
    <nav aria-label="Pagination" className="flex items-center gap-3">
      <Button
        variant="outline"
        size="icon"
        aria-label="Previous page"
        disabled={page <= 1}
        onClick={() => change(page - 1)}
      >
        <ChevronLeft />
      </Button>
      {page} / {totalPages}
      <Button
        variant="outline"
        size="icon"
        aria-label="Next page"
        disabled={page >= totalPages}
        onClick={() => change(page + 1)}
      >
        <ChevronRight />
      </Button>
    </nav>
  );
}
export function Status({
  tone = "green",
  children,
}: {
  tone?: "green" | "amber" | "red" | "neutral";
  children: ReactNode;
}) {
  return <span className={"status " + tone}>{children}</span>;
}
export function Profile({ name, note }: { name: string; note: string }) {
  return (
    <div className="profile">
      <span className="avatar" aria-hidden>
        {name
          .split(" ")
          .map((n) => n[0])
          .slice(0, 2)}
      </span>
      <div>
        <strong>{name}</strong>
        <small>{note}</small>
      </div>
    </div>
  );
}
export function PageHeader({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <header className="page-head">
      <h1>{title}</h1>
      {children}
    </header>
  );
}
