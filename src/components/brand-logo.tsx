import { ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  compact?: boolean;
  className?: string;
}

export function BrandLogo({ compact = false, className }: BrandLogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-sm">
        <ShieldCheck className="h-4 w-4" strokeWidth={2.2} />
      </span>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-base font-semibold tracking-tight text-slate-900">
            Copyledger
          </span>
          <span className="text-[11px] font-medium text-slate-500">
            Factual-Diff Catalog Ops
          </span>
        </span>
      )}
    </span>
  );
}
