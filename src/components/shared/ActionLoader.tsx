"use client";

import { CircleNotch } from "@phosphor-icons/react";
import React from "react";

export function ActionLoader({
  label,
  className = "",
}: {
  label: string;
  className?: string;
}) {
  return (
    <span
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-2 text-xs font-medium text-[#1e3a8a] ${className}`}
    >
      <CircleNotch size={15} className="animate-spin shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
