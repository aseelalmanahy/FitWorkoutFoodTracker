import { describe, expect, it } from "vitest";
import { acceptItem, addItem, buildMealReview, canFindFood, chooseName, describeIdentity, describeSuggestion, isCorrected, markLogged, markUnknown, removeItem, renameItem, searchQueryFor, type ReviewItem } from "./meal-review";
import type { MealIdentification } from "./meal-identification";

const ident: MealIdentification = {
  containsFood: true,
  items: [
    { name: "grilled steak", category: "meat", certainty: "likely", observation: "Dark seared meat", possibleIngredients: [], preparation: "grilled", alternatives: [] },
    { name: "green vegetable, possibly broccoli", category: "vegetable", certainty: "possible", observation: "Green florets", possibleIngredients: ["broccoli"], preparation: null, alternatives: [] },
    { name: null, category: "unknown", certainty: "unknown", observation: "A dark shape", possibleIngredients: [], preparation: null, alternatives: [] },
    { name: "ramen", category: "mixed_dish", certainty: "possible", observation: "A noodle soup", possibleIngredients: [], preparation: null, alternatives: ["pho", "hot and sour soup"] },
  ],
};
const start = () => buildMealReview(ident);
const find = (items: ReviewItem[], id: string) => items.find((i) => i.id === id)!;
const [steak, broccoli, mystery, soup] = ["suggested-0", "suggested-1", "suggested-2", "suggested-3"];
/** The person picks the AI's first name: what "accepting the suggestion" is now. */
const picked = (items: ReviewItem[], id: string) => chooseName(items, id, find(items, id).choices[0]);

describe("starting from suggestions", () => {
  it("makes one separate item for each food, none of them reviewed", () => {
    const items = start();
    expect(items).toHaveLength(4);
    expect(items.every((i) => i.status === "suggested")).toBe(true);
  });

  it("GR-0011: no name is filled in for the person, not even the AI's first; its names are choices, most likely first", () => {
    for (const item of start()) expect(item.name).toBe("");
    expect(find(start(), soup).choices).toEqual(["ramen", "pho", "hot and sour soup"]);
    expect(find(start(), steak).choices).toEqual(["grilled steak"]);
    expect(find(start(), mystery).choices).toEqual([]);
    expect(find(start(), soup).suggestedName).toBe("ramen");
  });

  it("holds no amount of any kind, so none can be carried forward", () => {
    const allowed = ["category", "certainty", "choices", "id", "name", "observation", "possibleIngredients", "preparation", "status", "suggestedName"];
    for (const item of start()) expect(Object.keys(item).sort()).toEqual(allowed);
    for (const item of addItem([])) expect(Object.keys(item).sort()).toEqual(allowed);
  });

  it("says what the AI suggested, in words that don't read as fact", () => {
    const items = start();
    expect(describeSuggestion(items[0])).toBe("Likely grilled steak.");
    expect(describeSuggestion(items[1])).toBe("Possibly green vegetable, possibly broccoli.");
    expect(describeSuggestion(items[2])).toBe("This food couldn't be identified.");
    expect(describeSuggestion(items[3])).toBe("Possibly ramen, pho or hot and sour soup.");
    expect(describeSuggestion(addItem([])[0])).toBe("Added by you.");
  });
});

describe("a suggestion is never used until the person picks it or types a name", () => {
  it("nothing can be searched for at the start (GR-0011: no AI name steers the search)", () => {
    for (const item of start()) {
      expect(canFindFood(item)).toBe(false);
      expect(searchQueryFor(item)).toBeNull();
    }
    // Accepting an empty name does nothing.
    expect(find(acceptItem(start(), steak), steak).status).toBe("suggested");
  });

  it("a picked choice becomes the query, and nothing else does", () => {
    const item = find(chooseName(start(), soup, "pho"), soup);
    expect(item).toMatchObject({ name: "pho", status: "accepted" });
    expect(searchQueryFor(item)).toBe("pho");
  });

  it("only one of the AI's own choices can be picked", () => {
    expect(find(chooseName(start(), soup, "pizza"), soup)).toMatchObject({ name: "", status: "suggested" });
    expect(find(chooseName(start(), mystery, ""), mystery).status).toBe("suggested");
  });

  it("an empty name can't be accepted", () => {
    expect(find(acceptItem(start(), mystery), mystery).status).toBe("suggested");
    expect(find(acceptItem(renameItem(start(), steak, "   "), steak), steak).status).toBe("suggested");
  });

  it("a name too short to search can't be searched for", () => {
    const item = find(acceptItem(renameItem(start(), steak, "x"), steak), steak);
    expect(canFindFood(item)).toBe(false);
    expect(searchQueryFor(item)).toBeNull();
  });

  it("the query uses the person's words, not the AI's", () => {
    const item = find(acceptItem(renameItem(start(), broccoli, "  green beans "), broccoli), broccoli);
    expect(searchQueryFor(item)).toBe("green beans");
  });
});

describe("correcting", () => {
  it("changing a name needs accepting again", () => {
    const renamed = renameItem(picked(start(), steak), steak, "pork chop");
    expect(find(renamed, steak).status).toBe("suggested");
    expect(searchQueryFor(find(renamed, steak))).toBeNull();
  });

  it("records that a typed name isn't one the AI offered, and keeps what was suggested", () => {
    const item = find(renameItem(start(), steak, "pork chop"), steak);
    expect(isCorrected(item)).toBe(true);
    expect(item.suggestedName).toBe("grilled steak");
    expect(isCorrected(find(start(), steak))).toBe(false);
    expect(isCorrected(find(chooseName(start(), soup, "pho"), soup))).toBe(false);
  });

  it("a name supplied for an unidentified food isn't a correction", () => {
    expect(isCorrected(find(renameItem(start(), mystery, "lentils"), mystery))).toBe(false);
  });
});

describe("removing, adding and marking unknown", () => {
  it("removes only the chosen item", () => {
    expect(removeItem(start(), steak).map((i) => i.id)).toEqual([broccoli, mystery, soup]);
  });

  it("adds a food the AI missed, empty, with nothing from the AI", () => {
    const items = addItem(start());
    const added = items[items.length - 1];
    expect(items).toHaveLength(5);
    expect(added).toMatchObject({ name: "", suggestedName: "", choices: [], status: "suggested", certainty: null, observation: null, possibleIngredients: [] });
  });

  it("two added foods stay separate", () => {
    const items = addItem(addItem([]));
    expect(new Set(items.map((i) => i.id)).size).toBe(2);
  });

  it("marking unknown clears the name and can't be searched for", () => {
    const item = find(markUnknown(picked(start(), steak), steak), steak);
    expect(item).toMatchObject({ name: "", status: "unknown" });
    expect(searchQueryFor(item)).toBeNull();
  });

  it("an unknown item can be named later, and accepted", () => {
    const named = renameItem(markUnknown(start(), steak), steak, "beef");
    expect(find(acceptItem(named, steak), steak).status).toBe("accepted");
  });
});

describe("logging", () => {
  const logged = () => markLogged(picked(start(), steak), steak);

  it("a saved entry always shows as logged, even if the item changed during the save", () => {
    expect(find(logged(), steak).status).toBe("logged");
    const renamed = renameItem(picked(start(), steak), steak, "changed mid-save");
    expect(find(renamed, steak).status).toBe("suggested");
    expect(find(markLogged(renamed, steak), steak).status).toBe("logged");
    expect(find(markLogged(markUnknown(start(), steak), steak), steak).status).toBe("logged");
  });

  it("marking one item logged leaves the others alone", () => {
    expect(find(logged(), broccoli).status).toBe("suggested");
  });

  it("only an accepted item can be searched for, so nothing else reaches a save", () => {
    expect(searchQueryFor(find(start(), steak))).toBeNull();
    expect(searchQueryFor(find(picked(start(), steak), steak))).toBe("grilled steak");
  });

  it("a logged item can't be changed, picked again, removed, or searched for again", () => {
    expect(find(renameItem(logged(), steak, "x"), steak).name).toBe("grilled steak");
    expect(find(chooseName(markLogged(chooseName(start(), soup, "pho"), soup), soup, "ramen"), soup).name).toBe("pho");
    expect(find(markUnknown(logged(), steak), steak).status).toBe("logged");
    expect(find(removeItem(logged(), steak), steak)).toBeDefined();
    expect(searchQueryFor(find(logged(), steak))).toBeNull();
  });

  it("logging one food leaves the others alone", () => {
    expect(find(logged(), broccoli).status).toBe("suggested");
  });
});

describe("who decided what a food is", () => {
  it("separates picking the AI's name from typing one, and from adding, and never mentions nutrition", () => {
    const chose = describeIdentity({ name: "white rice", suggestedName: "white rice", choices: ["white rice", "fried rice"] });
    const choseSecond = describeIdentity({ name: "fried rice", suggestedName: "white rice", choices: ["white rice", "fried rice"] });
    const typed = describeIdentity({ name: "basmati rice", suggestedName: "white rice", choices: ["white rice", "fried rice"] });
    const added = describeIdentity({ name: "rice", suggestedName: "", choices: [] });
    expect(chose).toBe("You chose white rice from the AI's suggestions.");
    expect(choseSecond).toBe("You chose fried rice from the AI's suggestions.");
    expect(typed).toBe("You typed basmati rice; the AI had suggested white rice, fried rice.");
    expect(added).toBe("You added this food yourself.");
    for (const text of [chose, choseSecond, typed, added]) expect(text).not.toMatch(/verified|accurate|calorie|nutrition/i);
  });
});
