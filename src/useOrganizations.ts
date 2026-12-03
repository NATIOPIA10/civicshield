import { useCallback, useEffect, useState } from "react";
import { listOrganizations } from "./api/client";
import type { Organization } from "./types";

/** Loads the organization list and gives a helper to turn an id into a name. `loaded` is false until the first answer arrives. */
export function useOrganizations() {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const reload = useCallback(() => {
    setError("");
    setLoaded(false);
    listOrganizations()
      .then((o) => setOrgs(o))
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Organizations could not be loaded."))
      .finally(() => setLoaded(true));
  }, []);
  useEffect(reload, [reload]);
  const orgName = (id?: string | null) => orgs.find((o) => o.id === id)?.name;
  return { orgs, orgName, reload, loaded, error };
}
