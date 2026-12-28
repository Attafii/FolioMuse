import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { BrowseExplorer } from "@/components/browse/browse-explorer";
import { CARD_FIXTURES } from "@/components/gallery-card-fixtures";
import { DEFAULT_BROWSE_STATE } from "@/lib/browse/browse-types";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/browse",
  useRouter: () => ({ replace: vi.fn() }),
}));
vi.mock("@/hooks/use-telemetry", () => ({
  useTelemetry: () => ({ impression: vi.fn() }),
  sectionVisibilityKey: () => "synthetic",
}));

describe("browse server rendering", () => {
  it("renders real initial results and crawlable pagination without effects", () => {
    const item = CARD_FIXTURES.mediaPresent;
    const html = renderToStaticMarkup(<BrowseExplorer
      initialState={DEFAULT_BROWSE_STATE}
      initialPage={{ items: [item], total: 24, page: 1, pageSize: 12 }}
    />);
    expect(html).toContain(item.title);
    expect(html).toContain(`href="/gallery/${item.id}"`);
    expect(html).toContain('href="/browse?page=2"');
    expect(html).toContain("24 portfolios");
    expect(html).not.toContain('data-testid="browse-skeleton"');
  });

  it("does not reuse a seed for a different query", () => {
    const item = CARD_FIXTURES.mediaPresent;
    const html = renderToStaticMarkup(<BrowseExplorer
      initialState={{ ...DEFAULT_BROWSE_STATE, q: "other" }}
      initialPage={{ items: [item], total: 1, page: 1, pageSize: 12 }}
    />);
    expect(html).not.toContain(item.title);
    expect(html).toContain('data-testid="browse-skeleton"');
  });
});
