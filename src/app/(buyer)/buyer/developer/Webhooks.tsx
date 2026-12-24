"use client";

import { useRef, useState, type SubmitEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { useTranslations } from "next-intl";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import { WEBHOOK_EVENTS } from "@/lib/developer-options";
import { useApiError } from "@/lib/use-api-error";
import { DELIVERIES, ENDPOINTS, eventKey, loadEndpoints, useOutcome, type Endpoint } from "./data";
import { Card, Choices, OneTime, dangerLook, inputLook, labelLook, primaryLook, quietLook } from "./parts";

export default function Webhooks() {
  const t = useTranslations("buyerDeveloper");
  const tc = useTranslations("common");
  const errorText = useApiError();
  const sayOutcome = useOutcome();
  const qc = useQueryClient();
  const form = useRef<HTMLFormElement>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const { data, isPending, error } = useQuery({ queryKey: ENDPOINTS, queryFn: loadEndpoints });

  const create = useMutation({
    mutationFn: (v: { url: string; events: string[] }) => axios.post("/api/v1/webhooks", v).then((r) => r.data),
    onSuccess: (made) => {
      setSecret(made.secret);
      form.current?.reset();
      qc.invalidateQueries({ queryKey: ENDPOINTS });
    },
    onError: (err) => toast.error(errorText(err)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => axios.delete(`/api/v1/webhooks/${id}`),
    onSuccess: () => toast.success(t("hooks.removed")),
    onError: (err) => toast.error(errorText(err)),
    onSettled: () => qc.invalidateQueries({ queryKey: ENDPOINTS }),
  });
  const test = useMutation({
    mutationFn: (id: string) => axios.post(`/api/v1/webhooks/${id}/test`).then((r) => r.data),
    onSuccess: sayOutcome,
    onError: (err) => toast.error(errorText(err)),
    onSettled: () => qc.invalidateQueries({ queryKey: DELIVERIES }),
  });

  function onSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = new FormData(e.currentTarget);
    create.mutate({ url: String(values.get("url")).trim(), events: values.getAll("events").map(String) });
  }

  async function askRemove(endpoint: Endpoint) {
    const { isConfirmed } = await Swal.fire({
      title: t("hooks.removeTitle"),
      text: t("hooks.removeBody", { url: endpoint.url }),
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: t("hooks.remove"),
      cancelButtonText: tc("cancel"),
      confirmButtonColor: "#b91c1c",
    });
    if (isConfirmed) remove.mutate(endpoint._id);
  }

  return (
    <Card title={t("hooks.title")} body={t("hooks.body")}>
      {secret && <OneTime key={secret} title={t("hooks.madeTitle")} body={t("hooks.madeBody")} value={secret} onDone={() => setSecret(null)} />}

      {isPending ? (
        <p className="text-sm text-primary/70">{tc("loading")}</p>
      ) : error ? (
        <p className="text-sm text-red-700">{errorText(error)}</p>
      ) : data.length === 0 ? (
        <p className="text-sm text-primary/70">{t("hooks.none")}</p>
      ) : (
        <ul className="divide-y divide-primary/5">
          {data.map((h) => (
            <li key={h._id} className="py-3 flex flex-wrap items-start justify-between gap-3 text-sm">
              <div className="min-w-0 space-y-1">
                <p lang="en" className="font-semibold text-primary break-all">{h.url}</p>
                <p className="text-primary/70">{h.events.map((e) => t(`events.${eventKey(e)}`)).join(" · ")}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => test.mutate(h._id)} disabled={test.isPending} aria-label={t("hooks.testNamed", { url: h.url })} className={quietLook}>
                  {test.isPending && test.variables === h._id ? t("sending") : t("hooks.test")}
                </button>
                <button type="button" onClick={() => askRemove(h)} disabled={remove.isPending} aria-label={t("hooks.removeNamed", { url: h.url })} className={dangerLook}>
                  {t("hooks.remove")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <form ref={form} method="post" onSubmit={onSubmit} className="space-y-4 border-t border-primary/5 pt-5">
        <div>
          <label htmlFor="webhook-url" className={labelLook}>{t("hooks.url")}</label>
          <input id="webhook-url" name="url" type="url" inputMode="url" required maxLength={500} autoComplete="off" placeholder="https://example.com/taskhub" className={`${inputLook} sm:max-w-md`} />
        </div>
        <Choices legend={t("hooks.when")} name="events" options={WEBHOOK_EVENTS.map((e) => ({ value: e, text: t(`events.${eventKey(e)}`) }))} checked={() => true} />
        <button type="submit" disabled={create.isPending} className={primaryLook}>
          {create.isPending ? tc("loading") : t("hooks.create")}
        </button>
      </form>
    </Card>
  );
}
