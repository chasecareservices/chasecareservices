/** The ChaseCare learning pathway and "what next" suggestions. No server code: unit tested. */

export type PathwayCourse = { id: string; slug: string; title: string; pathway_step: number | null; next_course_id: string | null };

/** Courses in the pathway, in order. */
export function pathwayCourses<T extends PathwayCourse>(courses: T[]): T[] {
  return courses.filter((c) => c.pathway_step !== null).sort((a, b) => (a.pathway_step ?? 0) - (b.pathway_step ?? 0) || a.title.localeCompare(b.title));
}

/**
 * Up to `max` courses to suggest next: each finished course's chosen next course, then the next
 * step in the pathway; for someone who hasn't finished anything, the first step. Never a course
 * they are already on or have finished.
 */
export function recommendNext<T extends PathwayCourse>(courses: T[], enrolledIds: Iterable<string>, completedIds: Iterable<string>, max = 2): T[] {
  const enrolled = new Set(enrolledIds);
  const completed = new Set(completedIds);
  const byId = new Map(courses.map((c) => [c.id, c]));
  const pathway = pathwayCourses(courses);
  const out: T[] = [];
  const add = (c: T | undefined) => {
    if (c && !enrolled.has(c.id) && !completed.has(c.id) && !out.includes(c) && out.length < max) out.push(c);
  };
  const done = courses.filter((c) => completed.has(c.id));
  if (!done.length) {
    // Nothing finished yet: start at the beginning (or the first step they haven't started).
    add(pathway.find((c) => !enrolled.has(c.id)));
    return out;
  }
  for (const c of done) add(c.next_course_id ? byId.get(c.next_course_id) : undefined);
  const highest = Math.max(0, ...done.map((c) => c.pathway_step ?? 0));
  for (const c of pathway) if ((c.pathway_step ?? 0) > highest) add(c);
  return out;
}
