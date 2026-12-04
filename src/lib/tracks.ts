import { TRACKS, type TrackId } from '@/consts';
import { getNotes, type NoteEntry } from '@/lib/notes';

export type Track = (typeof TRACKS)[number];

export function getTrack(id: TrackId | undefined): Track | undefined {
  return id ? TRACKS.find((t) => t.id === id) : undefined;
}

/** Visible articles for one track, newest first */
export async function getTrackNotes(id: TrackId): Promise<NoteEntry[]> {
  return (await getNotes()).filter((n) => n.data.track === id);
}

/** Article count per track, for the Vol. 1 checklist */
export async function getTrackCounts(): Promise<Map<TrackId, number>> {
  const counts = new Map<TrackId, number>(TRACKS.map((t) => [t.id, 0]));
  for (const note of await getNotes()) {
    if (note.data.track) counts.set(note.data.track, (counts.get(note.data.track) ?? 0) + 1);
  }
  return counts;
}
