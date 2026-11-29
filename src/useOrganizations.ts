import { useCallback, useEffect, useState } from "react";
import { listOrganizations } from "./api/client";
import type { Organization } from "./types";

/** Loads the organization list and gives a helper to turn an id into a name. `loaded` is false until the first answer arrives. */
export function useOrganizations() {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [loaded, setLoaded] = useState(false);
  const reload = useCallback(() => { listOrganizations().then((o) => { setOrgs(o); setLoaded(true); }); }, []);
  useEffect(reload, [reload]);
  const orgName = (id?: string | null) => orgs.find((o) => o.id === id)?.name;
  return { orgs, orgName, reload, loaded };
}
