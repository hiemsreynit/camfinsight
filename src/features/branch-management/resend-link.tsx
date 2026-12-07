"use client";

import { useEffect, useState } from "react";
import type { ManagerRow } from "@/lib/business-rows";
import { fill, managerList } from "./content";
import { cooldownLeft } from "./rules";

export function ResendLabel({ row }: { row: Pick<ManagerRow, "last_sent_ms"> }) {
  const sent = row.last_sent_ms;
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    if (sent === null) return;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      if (cooldownLeft({ last_sent_ms: sent }, time) === 0) clearInterval(timer);
    };
    const timer = setInterval(tick, 1000);
    tick();
    return () => clearInterval(timer);
  }, [sent]);

  const left = sent === null || now === null ? 0 : cooldownLeft({ last_sent_ms: sent }, now);
  return <>{left > 0 ? fill(managerList.resendIn, { seconds: left }) : managerList.resend}</>;
}
