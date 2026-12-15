"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button, inputClass } from "@/components/ui";
import { MAX_TEAM_VIDEO_MB } from "@/lib/teamVideoLimits";

function describe(data: unknown): string {
    if (!data) {
        return "";
    }
    if (typeof data === "string") {
        return data;
    }
    if (Array.isArray(data)) {
        return data.map(describe).filter(Boolean).join(" ");
    }
    if (typeof data === "object") {
        return Object.values(data as Record<string, unknown>)
            .map(describe)
            .filter(Boolean)
            .join(" ");
    }
    return String(data);
}

/**
 * Records the demonstration video with the phone's camera (or picks one from
 * the gallery) and sends it with a progress bar
 */
export function VideoRecorder({
    exercise,
    organizations,
}: {
    exercise: number;
    organizations: { id: string; name: string }[];
}) {
    const router = useRouter();
    const camera = useRef<HTMLInputElement>(null);
    const gallery = useRef<HTMLInputElement>(null);
    const [file, setFile] = useState<File | null>(null);
    const [preview, setPreview] = useState("");
    const [note, setNote] = useState("");
    const [organization, setOrganization] = useState(organizations[0].id);
    const [progress, setProgress] = useState<number | null>(null);
    const [error, setError] = useState("");

    function pick(chosen: File | undefined) {
        setError("");
        if (preview) {
            URL.revokeObjectURL(preview);
        }
        if (!chosen) {
            setFile(null);
            setPreview("");
            return;
        }
        if (!chosen.type.startsWith("video/")) {
            setError("Escolha um vídeo.");
            return;
        }
        if (chosen.size > MAX_TEAM_VIDEO_MB * 1024 * 1024) {
            setError(
                `O vídeo tem ${Math.round(chosen.size / 1024 / 1024)} MB e o limite é ${MAX_TEAM_VIDEO_MB} MB. Grave um vídeo mais curto (até 1 minuto).`,
            );
            return;
        }
        setFile(chosen);
        setPreview(URL.createObjectURL(chosen));
    }

    function send() {
        if (!file || progress !== null) {
            return;
        }
        const body = new FormData();
        body.set("organization", organization);
        body.set("exercise", String(exercise));
        body.set("note", note);
        body.set("file", file);
        const request = new XMLHttpRequest();
        request.open("POST", "/api/videos-exercicio");
        request.upload.onprogress = (event) => {
            if (event.lengthComputable) {
                setProgress(Math.round((event.loaded / event.total) * 100));
            }
        };
        request.onload = () => {
            setProgress(null);
            if (request.status >= 200 && request.status < 300) {
                pick(undefined);
                setNote("");
                router.replace(`/pro/exercicios/${exercise}?enviado=1`);
                router.refresh();
                return;
            }
            let data: unknown = null;
            try {
                data = JSON.parse(request.responseText);
            } catch {}
            setError(
                describe(data) || "Não foi possível enviar. Tente de novo.",
            );
        };
        request.onerror = () => {
            setProgress(null);
            setError("Sem conexão. Tente de novo.");
        };
        setError("");
        setProgress(0);
        request.send(body);
    }

    return (
        <div className="flex flex-col gap-4">
            {error && (
                <p role="alert" className="text-sm text-red-700">
                    {error}
                </p>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
                <Button
                    type="button"
                    onClick={() => camera.current?.click()}
                    disabled={progress !== null}
                >
                    🎥 Gravar vídeo
                </Button>
                <Button
                    type="button"
                    variant="secondary"
                    onClick={() => gallery.current?.click()}
                    disabled={progress !== null}
                >
                    Escolher da galeria
                </Button>
                <input
                    ref={camera}
                    type="file"
                    accept="video/*"
                    capture="environment"
                    aria-label="Gravar vídeo com a câmera"
                    className="sr-only"
                    onChange={(event) => pick(event.target.files?.[0])}
                />
                <input
                    ref={gallery}
                    type="file"
                    accept="video/mp4,video/quicktime,video/webm"
                    aria-label="Escolher vídeo da galeria"
                    className="sr-only"
                    onChange={(event) => pick(event.target.files?.[0])}
                />
            </div>
            <p className="text-xs text-gray-500">
                Dica: celular deitado, corpo inteiro no quadro, até 1 minuto.
                Limite de {MAX_TEAM_VIDEO_MB} MB.
            </p>

            {file && (
                <div className="flex flex-col gap-3">
                    <video
                        src={preview}
                        controls
                        playsInline
                        className="max-h-80 w-full max-w-sm rounded-xl bg-black"
                    />
                    <label className="flex flex-col gap-1 text-sm font-medium">
                        Dica de execução para o paciente (opcional)
                        <input
                            value={note}
                            maxLength={300}
                            onChange={(event) => setNote(event.target.value)}
                            placeholder="Ex.: joelhos na direção dos pés"
                            className={inputClass}
                        />
                    </label>
                    {organizations.length > 1 && (
                        <label className="flex flex-col gap-1 text-sm font-medium">
                            Organização
                            <select
                                value={organization}
                                onChange={(event) =>
                                    setOrganization(event.target.value)
                                }
                                className={inputClass}
                            >
                                {organizations.map((o) => (
                                    <option key={o.id} value={o.id}>
                                        {o.name}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}
                    {progress !== null && (
                        <div className="flex flex-col gap-1" role="status">
                            <div className="h-2 overflow-hidden rounded-full bg-navy-100">
                                <div
                                    className="h-full bg-navy-700 transition-all"
                                    style={{ width: `${progress}%` }}
                                />
                            </div>
                            <p className="text-xs text-gray-600">
                                {progress < 100
                                    ? `Enviando… ${progress}%`
                                    : "Conferindo o vídeo…"}
                            </p>
                        </div>
                    )}
                    <div className="flex gap-2">
                        <Button
                            type="button"
                            onClick={send}
                            disabled={progress !== null}
                        >
                            Salvar vídeo
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            onClick={() => pick(undefined)}
                            disabled={progress !== null}
                        >
                            Descartar
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}
