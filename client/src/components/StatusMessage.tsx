import type { ReactNode } from "react";

interface StatusMessageProps {
  type: "error" | "success";
  children: ReactNode;
}

export function StatusMessage({ type, children }: StatusMessageProps) {
  return (
    <p
      className={`status-message ${type}`}
      role={type === "error" ? "alert" : "status"}
    >
      {children}
    </p>
  );
}
