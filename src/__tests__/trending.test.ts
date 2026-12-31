import { describe, expect, it } from "vitest";
import { parseTrendingHtml } from "../trending.ts";

// One github.com/trending row as served in December 2026: the star and fork
// counts follow a multi-element <svg> icon inside their links.
const ROW = `
<article class="Box-row">
  <h2 class="h3 lh-condensed"><a href="/cursor/plugins" class="Link">cursor / plugins</a></h2>
  <p class="col-9 color-fg-muted my-1 pr-4">Official Cursor plugin spec</p>
  <div class="f6 color-fg-muted mt-2">
    <span itemprop="programmingLanguage">TypeScript</span>
    <a href="/cursor/plugins/stargazers" class="Link Link--muted d-inline-block"><svg aria-label="star" class="octicon octicon-star" viewBox="0 0 16 16">
    <path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612Z"></path>
</svg>
        32,686</a>
    <a href="/cursor/plugins/forks" class="Link Link--muted d-inline-block"><svg aria-label="fork" class="octicon octicon-repo-forked" viewBox="0 0 16 16">
    <path d="M5 5.372v.878c0 .414.336.75.75.75h4.5Z"></path>
</svg>
        3,452</a>
    <span class="d-inline-block float-sm-right">2,574 stars today</span>
  </div>
</article>`;

describe("parseTrendingHtml", () => {
  it("reads total stars and forks next to SVG icons", () => {
    expect(parseTrendingHtml(ROW + ROW.replaceAll("cursor/plugins", "a/b"))).toEqual([
      {
        fullName: "cursor/plugins",
        description: "Official Cursor plugin spec",
        language: "TypeScript",
        todayStars: 2574,
        totalStars: 32686,
        forks: 3452,
        url: "https://github.com/cursor/plugins",
      },
      expect.objectContaining({ fullName: "a/b", totalStars: 32686, forks: 3452 }),
    ]);
  });
});
