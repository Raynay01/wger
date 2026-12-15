import { proxyFile } from "@/lib/fileProxy";

/** The photo or video of a chat message, with range requests for videos */
export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const { id } = await params;
    if (!/^[0-9a-f-]{36}$/.test(id)) {
        return new Response(null, { status: 404 });
    }
    return proxyFile(request, `care-message/${id}/attachment/`);
}
