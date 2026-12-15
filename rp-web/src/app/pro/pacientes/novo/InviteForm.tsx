"use client";

import { useState, useTransition } from "react";
import { Button, Field, inputClass, Notice } from "@/components/ui";
import { PROFESSION_LABELS } from "@/lib/brand";
import { invitationMessage, whatsappUrl } from "@/lib/whatsapp";
import { createInvitationLink, invitePatient } from "../../actions";

type Organization = { id: string; name: string };

/**
 * The invitation form: by email (the patient sees it when logging in with it)
 * or by WhatsApp in one step (the invitation is created and WhatsApp opens
 * with the link, the email then is optional)
 */
export function InviteForm({
    organizations,
    disciplines,
}: {
    organizations: Organization[];
    disciplines: string[];
}) {
    const [sending, setSending] = useState(false);
    const [error, setError] = useState("");
    const [sent, setSent] = useState<{ link: string; url: string } | null>(
        null,
    );
    const [emailing, startEmail] = useTransition();

    async function byWhatsapp(form: HTMLFormElement) {
        setSending(true);
        setError("");
        const data = new FormData(form);
        const result = await createInvitationLink(data);
        setSending(false);
        if (!result.link) {
            setError(result.error ?? "O convite não pôde ser criado.");
            return;
        }
        const url = whatsappUrl(
            String(data.get("whatsapp") ?? ""),
            invitationMessage(String(data.get("discipline")), result.link),
        );
        setSent({ link: result.link, url });
        window.location.href = url;
    }

    return (
        <form
            onSubmit={(event) => event.preventDefault()}
            className="flex flex-col gap-4"
        >
            <input type="hidden" name="back" value="/pro/pacientes/novo" />
            {error && <Notice tone="error">{error}</Notice>}
            {sent && (
                <Notice tone="success">
                    Convite criado e o WhatsApp foi aberto com a mensagem.{" "}
                    <a href={sent.url} className="font-semibold underline">
                        Abrir o WhatsApp de novo
                    </a>
                </Notice>
            )}
            <Field label="WhatsApp do paciente, com DDD (opcional: sem ele, você escolhe o contato no WhatsApp)">
                <input
                    name="whatsapp"
                    type="tel"
                    inputMode="tel"
                    autoComplete="off"
                    placeholder="14 99999-0000"
                    className={inputClass}
                />
            </Field>
            <Field label="E-mail do paciente (opcional no WhatsApp; de preferência o Gmail que ele usa para entrar)">
                <input
                    name="invited_email"
                    type="email"
                    className={inputClass}
                />
            </Field>
            <Field label="Acompanhamento">
                <select name="discipline" className={inputClass}>
                    {disciplines.map((d) => (
                        <option key={d} value={d}>
                            {PROFESSION_LABELS[d]}
                        </option>
                    ))}
                </select>
            </Field>
            {organizations.length > 1 ? (
                <Field label="Organização">
                    <select name="organization" className={inputClass}>
                        {organizations.map((o) => (
                            <option key={o.id} value={o.id}>
                                {o.name}
                            </option>
                        ))}
                    </select>
                </Field>
            ) : (
                <input
                    type="hidden"
                    name="organization"
                    value={organizations[0].id}
                />
            )}
            <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                    type="button"
                    disabled={sending}
                    onClick={(event) => byWhatsapp(event.currentTarget.form!)}
                    className="sm:flex-1"
                >
                    {sending ? "Criando o convite…" : "Mandar pelo WhatsApp"}
                </Button>
                <Button
                    type="button"
                    variant="secondary"
                    className="sm:flex-1"
                    disabled={emailing}
                    onClick={(event) => {
                        const data = new FormData(event.currentTarget.form!);
                        if (!String(data.get("invited_email") ?? "").trim()) {
                            setError(
                                "Para convidar por e-mail, informe o e-mail do paciente.",
                            );
                            return;
                        }
                        setError("");
                        startEmail(() => invitePatient(data));
                    }}
                >
                    Convidar por e-mail
                </Button>
            </div>
        </form>
    );
}
