import type { InputHTMLAttributes } from "react";

export function Field({ label, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-slate-300">{label}</span>
      <input {...rest} className="w-full rounded-xl border border-line bg-panel px-3 py-2.5 text-white placeholder:text-slate-500 focus:border-accent" />
    </label>
  );
}
