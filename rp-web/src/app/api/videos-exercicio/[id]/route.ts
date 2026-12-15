import { proxyFile } from "@/lib/fileProxy";

/** A team's demonstration video of an exercise, with range requests */
export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const { id } = await params;
    if (!/^[0-9a-f-]{36}$/.test(id)) {
        return new Response(null, { status: 404 });
    }
    return proxyFile(request, `exercise-team-video/${id}/file/`);
}
