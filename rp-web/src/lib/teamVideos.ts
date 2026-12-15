import "server-only";
import { apiList } from "@/lib/api";

export type TeamVideo = {
    id: string;
    organization: string;
    exercise: number;
    note: string;
    uploaded_by_name: string;
    updated: string;
};

/** The team videos the user sees, by exercise (all of them without a list) */
export async function teamVideos(
    exercises?: (number | null | undefined)[],
): Promise<Map<number, TeamVideo>> {
    const ids = [
        ...new Set(
            (exercises ?? []).filter(
                (id): id is number => typeof id === "number",
            ),
        ),
    ];
    if (exercises && ids.length === 0) {
        return new Map();
    }
    const videos = await apiList<TeamVideo>(
        "exercise-team-video/",
        exercises ? { exercise__in: ids.join(",") } : {},
    );
    return new Map(videos.map((video) => [video.exercise, video]));
}
