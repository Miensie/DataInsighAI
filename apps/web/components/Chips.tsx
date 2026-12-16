"use client";
import Icon from "@/components/Icons";
import { tr } from "@/lib/i18n";

/** Choix de plusieurs variables par pastilles (plus simple qu'une liste à sélection multiple). */
export default function Chips({ options, value, onChange, label }: { options: string[]; value: string[]; onChange: (v: string[]) => void; label?: string }) {
  return (
    <div className="mt-1.5 flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map((c) => {
        const on = value.includes(c);
        return (
          <button key={c} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== c) : [...value, c])}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors ${on ? "border-electric bg-electric text-white" : "border-gray-200 bg-white text-gray-700 hover:border-electric/60"}`}>
            {on && <Icon name="check" className="h-3.5 w-3.5" />}{c}
          </button>
        );
      })}
      {options.length === 0 && <span className="text-sm text-gray-500">{tr("Aucune variable de ce type.")}</span>}
    </div>
  );
}
