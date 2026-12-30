"use client";
import { useFormStatus } from "react-dom";

export function SubmitButton({ children, busy, className = "btn" }: { children: React.ReactNode; busy: string; className?: string }) {
  const { pending } = useFormStatus();
  return <button className={className} disabled={pending}>{pending ? busy : children}</button>;
}
