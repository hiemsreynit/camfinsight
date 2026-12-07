"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useViewer } from "@/components/layout/use-viewer";
import { Fresh } from "@/components/shared/fresh";
import { PendingButton } from "@/components/shared/pending-button";
import { ScreenLoad } from "@/components/shared/screen-load";
import { notify } from "@/components/shared/toaster";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useFocusOnArrival } from "@/lib/use-focus";
import type { AlertType, NotificationPreferences } from "@/lib/types/notifications";
import { TelegramCard } from "@/features/profile-and-business/telegram-card";
import { KindIcon } from "./alert-icon";
import { alertDescriptions, alertNames, answers, fill, preferences as t, saveFailed, toasts } from "./content";
import { useNotificationRows } from "./notification-rows-provider";
import { ALERT_RULES, mergePreferences, resetMatrix, setInApp, setTelegram, typesForRole, type Matrix } from "./rules";
import { useNotificationsLoad } from "./use-notifications-load";
import { getNotificationPreferencesAction, updateNotificationPreferencesAction } from "./actions";

/** `embedded`: shown inside Settings (My account), which has its own page header and no breadcrumb */
export function PreferencesScreen({ embedded = false }: { embedded?: boolean } = {}) {
  return (
    <Fresh>
      <Screen embedded={embedded} />
    </Fresh>
  );
}

const SAVE = "save-preferences";

function Screen({ embedded }: { embedded: boolean }) {
  const root = useFocusOnArrival();
  const viewer = useViewer(null);
  const load = useNotificationsLoad();
  const state = viewer.ready ? load.state : "loading";
  // What the Telegram card last reported, so the switches follow a link or unlink without a reload
  const [telegramLinked, setTelegramLinked] = useState<boolean | null>(null);

  return (
    <div ref={root} className="flex flex-col gap-6">
      {embedded ? (
        <div className="min-w-0">
          <h2 tabIndex={-1} className="text-xl font-semibold outline-none">
            {t.title}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{t.text}</p>
        </div>
      ) : (
        <>
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink render={<Link href="/notifications" className="inline-flex h-10 items-center" />}>{t.breadcrumbHome}</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>{t.breadcrumbPage}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <div className="min-w-0">
            <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
              {t.title}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">{t.text}</p>
          </div>
        </>
      )}
      <ScreenLoad state={state} skeleton={<PreferencesSkeleton />} errorText={answers.loadFailed} retryLabel={answers.tryAgain} onRetry={load.retry}>
        {viewer.user ? <PreferencesMatrix user={viewer.user} telegramLinked={telegramLinked ?? !!viewer.user.telegram_chat_id} fails={load.fails} embedded={embedded} onTelegramChange={setTelegramLinked} /> : null}
      </ScreenLoad>
    </div>
  );
}

type PreferencesMatrixProps = { user: NonNullable<ReturnType<typeof useViewer>["user"]>; telegramLinked: boolean; fails: boolean; embedded: boolean; onTelegramChange: (linked: boolean) => void };

function PreferencesMatrix({ user, telegramLinked, fails, embedded, onTelegramChange }: PreferencesMatrixProps) {
  const { rows, update, run, isWaiting } = useNotificationRows();
  const stored: NotificationPreferences | null = rows.notification_preferences[user.user_id] ?? null;
  const [draft, setDraft] = useState<Matrix>(() => mergePreferences(stored, user));
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const saving = isWaiting(SAVE);

  const userId = user.user_id;

  useEffect(() => {
    let active = true;
    if (!fails) {
      void getNotificationPreferencesAction().then((res) => {
        if (!active) return;
        if (res.ok) {
          if (res.data) {
            update((current) => ({
              ...current,
              notification_preferences: {
                ...current.notification_preferences,
                [userId]: res.data,
              },
            }));
          }
          setDraft(mergePreferences(res.data ?? stored, user));
          setLoaded(true);
        } else {
          setFailed(true);
        }
      }).catch(() => {
        if (active) setFailed(true);
      });
    }
    return () => {
      active = false;
    };
    // fetch once per user: the answer itself changes `stored`, which must not fetch again
  }, [userId, fails, update]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (next: Matrix) => {
    setFailed(false);
    setDraft(next);
  };

  function save() {
    if (!loaded) return;
    setFailed(false);
    const alerts = draft;
    run({
      key: SAVE,
      fails,
      onAnswered: async () => {
        const res = await updateNotificationPreferencesAction({ version: 1, alerts });
        if (!res.ok) {
          setFailed(true);
          throw new Error(res.message);
        }
        update((current) => ({
          ...current,
          notification_preferences: {
            ...current.notification_preferences,
            [user.user_id]: res.data,
          },
        }));
        notify({ title: toasts.saved });
      },
      onFailed: () => setFailed(true),
    });
  }

  const baseline = useMemo(() => mergePreferences(stored, user), [stored, user]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline);
  const types = typesForRole(user);
  const groups = [
    { feed: "FINANCIAL", title: t.groupFinancial, types: types.filter((type) => ALERT_RULES[type].feed === "FINANCIAL") },
    { feed: "SYSTEM", title: t.groupSystem, types: types.filter((type) => ALERT_RULES[type].feed === "SYSTEM") },
  ].filter((group) => group.types.length > 0);

  return (
    <>
      {embedded ? (
        <div className="rounded-xl border bg-card">
          <TelegramCard onChange={onTelegramChange} />
        </div>
      ) : null}
      {telegramLinked || embedded ? null : (
        <p data-slot="telegram-banner" className="text-sm text-muted-foreground">
          {t.telegramBanner}{" "}
          <Link href="/settings/security" className="font-medium text-foreground underline underline-offset-4 hover:text-primary">
            {t.connectTelegram}
          </Link>
        </p>
      )}
      <div className="grid gap-x-14 gap-y-8 xl:grid-cols-2">
        {groups.map((group) => (
          <section key={group.feed} aria-labelledby={`prefs-${group.feed}`} className="min-w-0">
            <div className="grid items-end gap-3 border-b pb-2 md:grid-cols-[minmax(0,1fr)_5rem_5rem]">
              <h2 id={`prefs-${group.feed}`} className="text-base font-semibold">
                {group.title}
              </h2>
              <span aria-hidden="true" className="hidden text-center text-xs text-muted-foreground md:block">
                {t.columnInApp}
              </span>
              <span aria-hidden="true" className="hidden text-center text-xs text-muted-foreground md:block">
                {t.columnTelegram}
              </span>
            </div>
            <ul className="divide-y divide-border/60">
              {group.types.map((type) => (
                <PreferenceRow key={type} type={type} channels={draft[type]} telegramLinked={telegramLinked} onInApp={(on) => change(setInApp(draft, type, on))} onTelegram={(on) => change(setTelegram(draft, type, on))} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div data-slot="save-bar" className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-3 border-t bg-background/90 py-3 backdrop-blur">
        {failed ? (
          <p role="alert" className="mr-auto text-sm text-destructive">
            {saveFailed}
          </p>
        ) : dirty ? (
          <p role="status" className="mr-auto text-sm text-muted-foreground">
            {t.unsaved}
          </p>
        ) : null}
        <Button type="button" variant="outline" className="h-10 px-4" disabled={saving || !loaded} onClick={() => change(resetMatrix(draft, user, telegramLinked))}>
          {t.reset}
        </Button>
        <PendingButton type="button" compact pending={saving} disabled={!loaded || !dirty} onClick={save}>
          {t.save}
        </PendingButton>
      </div>
    </>
  );
}

function PreferenceRow({
  type,
  channels,
  telegramLinked,
  onInApp,
  onTelegram,
}: {
  type: AlertType;
  channels: { in_app: boolean; telegram: boolean } | undefined;
  telegramLinked: boolean;
  onInApp: (on: boolean) => void;
  onTelegram: (on: boolean) => void;
}) {
  const name = alertNames[type];
  const locked = ALERT_RULES[type].locked;
  const inApp = channels?.in_app ?? false;
  const telegram = channels?.telegram ?? false;
  return (
    <li data-row={type} className="grid gap-3 py-3.5 md:grid-cols-[minmax(0,1fr)_5rem_5rem] md:items-center">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="inline-flex items-center gap-2 text-sm font-medium">
          <KindIcon type={type} className="size-4 shrink-0 text-muted-foreground" />
          {name}
        </span>
        <p className="pl-6 text-sm text-muted-foreground">{alertDescriptions[type]}</p>
      </div>
      <div className="flex items-center justify-between gap-3 pl-6 md:justify-center md:pl-0">
        <span aria-hidden="true" className="text-sm md:hidden">
          {t.columnInApp}
        </span>
        <Switch
          data-field="in_app"
          aria-label={fill(t.switchName, { type: name, channel: t.columnInApp })}
          checked={inApp}
          disabled={locked}
          onCheckedChange={onInApp}
        />
      </div>
      <div className="flex items-center justify-between gap-3 pl-6 md:justify-center md:pl-0">
        <span aria-hidden="true" className="text-sm md:hidden">
          {t.columnTelegram}
        </span>
        <Switch
          data-field="telegram"
          aria-label={fill(t.switchName, { type: name, channel: t.columnTelegram })}
          checked={telegram}
          disabled={!telegramLinked || !inApp}
          onCheckedChange={onTelegram}
        />
      </div>
    </li>
  );
}

function PreferencesSkeleton() {
  return (
    <div aria-hidden="true" className="grid gap-x-14 gap-y-8 xl:grid-cols-2">
      {[5, 5].map((count, group) => (
        <div key={group} className="flex flex-col">
          <Skeleton className="mb-3 h-5 w-24" />
          {Array.from({ length: count }, (_, i) => (
            <div key={i} className="flex items-center gap-3 border-t py-3.5">
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-4 w-4/5" />
              </div>
              <Skeleton className="h-5 w-8" />
              <Skeleton className="h-5 w-8" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** What the page shows before its client screen has loaded: the heading and a same-shape skeleton */
export function PreferencesFallback() {
  return (
    <div className="flex flex-col gap-6">
      <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
        {t.title}
      </h1>
      <PreferencesSkeleton />
    </div>
  );
}
