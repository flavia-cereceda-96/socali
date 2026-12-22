import { expect, test } from "bun:test";

import { linkTitle, normalizeLink } from "./links";

test("a typed address is saved as a web link", () => {
  expect(normalizeLink("tickets.example.com/abc")).toBe("https://tickets.example.com/abc");
  expect(normalizeLink(" https://example.com ")).toBe("https://example.com");
  expect(normalizeLink("http://example.com/a?b=1")).toBe("http://example.com/a?b=1");
});

test("anything that is not a web address is refused", () => {
  expect(normalizeLink("")).toBeNull();
  expect(normalizeLink("buy tickets")).toBeNull();
  expect(normalizeLink("javascript:alert(1)")).toBeNull();
  expect(normalizeLink("localhost")).toBeNull();
});

test("the link shows the words its maker chose, or the site's name without them", () => {
  expect(linkTitle("Buy tickets here", "https://tickets.example.com/abc")).toBe("Buy tickets here");
  expect(linkTitle("  ", "https://www.tickets.example.com/abc?x=1")).toBe("tickets.example.com");
  expect(linkTitle(null, "https://example.com")).toBe("example.com");
});
