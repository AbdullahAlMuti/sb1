import { describe, expect, it } from "vitest";
import { templatePreview, templateProblem } from "./listingTemplate";

describe("templatePreview", () => {
  it("fills both ways of writing a field and empties unknown ones", () => {
    expect(templatePreview("{brand}|{{condition}}|{unknown}|")).toBe("Example Audio|New||");
  });
  it("leaves out pictures and links, like the extension", () => {
    expect(templatePreview('<img src="x">a https://example.com b')).toBe("a  b");
  });
});

describe("templateProblem", () => {
  it("accepts a plain template", () => {
    expect(templateProblem("Plain", '<div style="color: #333">{{description}}</div>')).toBeNull();
  });
  it("asks for a name and a place for the description", () => {
    expect(templateProblem(" ", "{description}")).toMatch(/name/);
    expect(templateProblem("Plain", "<p>{title}</p>")).toMatch(/description/);
  });
  it("refuses code", () => {
    for (const bad of ["<script>", '<b onclick="x">', "<a href='javascript:x'>", "<iframe>"]) expect(templateProblem("x", `{description}${bad}`)).toMatch(/not allow/);
  });
});
