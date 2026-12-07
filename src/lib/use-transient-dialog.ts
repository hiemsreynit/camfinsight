"use client";

import { useLayoutEffect, useState } from "react";

export function useTransientDialog<T = boolean>(closed: T = false as T) {
  const [value, setValue] = useState<T>(closed);
  useLayoutEffect(
    () => () => {
      setValue(closed);
    },
    [closed],
  );
  return [value, setValue] as const;
}
