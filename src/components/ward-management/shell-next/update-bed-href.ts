/**
 * Where "Update a bed" goes (REG-78): Capacity's bed map for a desk that may open Capacity, because
 * the old wards address only sends that desk back to the top of Capacity (D-375). Any other desk
 * keeps its wards page.
 */
export function updateBedHref(canOpen: (href: string) => boolean, wardsHref: string): string {
  return canOpen("/bedchart/capacity") ? "/bedchart/capacity#capacity-bed-map" : wardsHref;
}
