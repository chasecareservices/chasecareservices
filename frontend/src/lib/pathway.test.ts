import { describe, expect, it } from "vitest";
import { pathwayCourses, recommendNext } from "./pathway";

const c = (id: string, step: number | null, next: string | null = null) => ({ id, slug: id, title: id.toUpperCase(), pathway_step: step, next_course_id: next });
const courses = [c("intro", 1), c("safeguarding", 2), c("first-aid", 7), c("dementia", 6, "first-aid"), c("cooking", null)];

describe("learning pathway", () => {
  it("lists pathway courses in order", () => {
    expect(pathwayCourses(courses).map((x) => x.id)).toEqual(["intro", "safeguarding", "dementia", "first-aid"]);
  });

  it("suggests the first step to new learners", () => {
    expect(recommendNext(courses, [], []).map((x) => x.id)).toEqual(["intro"]);
  });

  it("suggests a course's chosen next course, then the next pathway step", () => {
    expect(recommendNext(courses, ["dementia"], ["dementia"]).map((x) => x.id)).toEqual(["first-aid"]);
    expect(recommendNext(courses, ["intro"], ["intro"]).map((x) => x.id)).toEqual(["safeguarding", "dementia"]);
  });

  it("never suggests a course already started or finished", () => {
    expect(recommendNext(courses, ["intro", "safeguarding"], ["intro"]).map((x) => x.id)).toEqual(["dementia", "first-aid"]);
    expect(recommendNext([c("a", null)], [], [])).toEqual([]);
  });
});
