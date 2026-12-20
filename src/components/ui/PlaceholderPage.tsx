import { Card } from "./Card";

/** Shell for pages whose features arrive in later phases. */
export function PlaceholderPage({ title, note }: { title: string; note: string }) {
  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">{title}</h1>
      <Card><p className="text-slate-300">{note}</p></Card>
    </div>
  );
}
