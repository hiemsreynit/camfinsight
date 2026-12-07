"use client";

import { PencilIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { Fresh } from "@/components/shared/fresh";
import { ScreenLoad, type LoadState } from "@/components/shared/screen-load";
import { Button } from "@/components/ui/button";
import type { BusinessSettings } from "@/lib/api/business";
import { getBusinessAction } from "@/lib/session/actions";
import { useArrivalFocus } from "@/lib/use-focus";
import { BusinessForm } from "./business-form";
import { BusinessView } from "./business-view";
import { ContactBanner } from "./contact-banner";
import { businessEdit, businessView, loadError } from "./content";
import { PageTitle } from "./page-title";
import { SettingsSkeleton } from "./settings-skeleton";

export function BusinessScreen() {
  return (
    <Fresh>
      <Screen />
    </Fresh>
  );
}

function Screen() {
  const { root, focusNext } = useArrivalFocus("h2");
  const { update: updateShared } = useBusinessRows();
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [business, setBusiness] = useState<BusinessSettings | null>(null);
  const [editing, setEditing] = useState(false);

  const syncSharedBusiness = useCallback(
    (data: BusinessSettings) => {
      updateShared((prev) => ({
        ...prev,
        business: {
          ...prev.business,
          business_id: data.business_id,
          business_name: data.business_name,
          exchange_rate: data.exchange_rate,
          email: data.email,
          phone_number: data.phone_number ?? "",
          address: data.address ?? "",
          country: data.country ?? "",
          logo: data.logo,
        },
      }));
    },
    [updateShared],
  );

  const fetchBusiness = useCallback(async () => {
    setLoadState("loading");
    const result = await getBusinessAction();
    if (result.ok) {
      setBusiness(result.data);
      syncSharedBusiness(result.data);
      setLoadState("ready");
    } else {
      setLoadState("error");
    }
  }, [syncSharedBusiness]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchBusiness();
  }, [fetchBusiness]);

  const ready = loadState === "ready" && business !== null;

  return (
    <div ref={root} className="flex flex-col gap-6" data-screen="business">
      <ContactBanner />
      <PageTitle
        title={editing ? businessEdit.heading : businessView.heading}
        subtitle={editing ? undefined : businessView.subtitle}
        action={
          ready && !editing ? (
            <Button
              type="button"
              variant="outline"
              className="h-10 px-4"
              onClick={() => {
                setEditing(true);
                focusNext("h2");
              }}
            >
              <PencilIcon aria-hidden="true" />
              {businessView.edit}
            </Button>
          ) : null
        }
      />
      <ScreenLoad
        state={loadState}
        skeleton={<SettingsSkeleton rows={5} />}
        errorText={loadError.text}
        retryLabel={loadError.tryAgain}
        onRetry={() => void fetchBusiness()}
      >
        {business ? (
          editing ? (
            <BusinessForm
              business={business}
              onUpdated={(updated) => {
                setBusiness(updated);
                syncSharedBusiness(updated);
              }}
              onDone={() => {
                setEditing(false);
                focusNext("h2");
              }}
            />
          ) : (
            <BusinessView business={business} />
          )
        ) : null}
      </ScreenLoad>
    </div>
  );
}
