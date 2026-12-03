import { useEffect, useState } from "react";
import { listPublicIssues } from "./api/client";
import type { PublicIssuesData } from "./types";

export function usePublicIssues() {
  const [data, setData] = useState<PublicIssuesData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    listPublicIssues()
      .then((result) => {
        if (active) setData(result);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Issues could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  return { data, error, loading };
}
