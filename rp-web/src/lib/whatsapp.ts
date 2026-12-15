import { APP_NAME, PROFESSION_LABELS } from "@/lib/brand";

/** wa.me with the number (country code added for Brazilian numbers), or without one to pick the contact */
export function whatsappUrl(phone: string, text: string): string {
    const digits = phone.replace(/\D/g, "");
    const number = digits && digits.length <= 11 ? `55${digits}` : digits;
    return `https://wa.me/${number}?${new URLSearchParams({ text })}`;
}

export function invitationMessage(discipline: string, link: string): string {
    const who = PROFESSION_LABELS[discipline]?.toLowerCase() ?? "profissional";
    return (
        `Olá! Este é o seu convite para o acompanhamento com ${who} no ${APP_NAME}. ` +
        `Abra o link, entre com a sua conta Google (ou crie a conta) e aceite o convite: ${link}`
    );
}
