"use client";

import { useIntegrationRows } from "./integration-rows-provider";

export function useUpdateRows() {
  const { update } = useIntegrationRows();
  return update;
}
