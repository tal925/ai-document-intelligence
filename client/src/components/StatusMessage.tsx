import type { ReactNode } from "react";

interface StatusMessageProps {
  type: "error" | "success";
  children: ReactNode;
}

// A message shown next to the action it describes.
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
